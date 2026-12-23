import type {Database,Statement} from './api.ts';
import {json,reject} from './api.ts';
import {invoiceCycle,splitCents,validDate,validMonth,localDate,type Card,type Invoice,type Installment} from '../src/model.ts';
type ReadBody=(req:Request)=>Promise<Record<string,unknown>>;
type CardRow=Card & {owner:string};
const day=(x:unknown):x is number=>typeof x==='number'&&Number.isInteger(x)&&x>=1&&x<=31;
export async function handleCards(req:Request,db:Database,owner:string,body:ReadBody):Promise<Response>{
 const url=new URL(req.url),path=url.pathname,method=req.method,st=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args);
 if(path==='/api/cards'&&method==='GET'){
  const month=url.searchParams.get('month');if(!validMonth(month))return reject(400,'Mês inválido.');
  const cards=(await st('SELECT id,name,closing_day,due_day FROM cards WHERE owner=? ORDER BY name',owner).all<Card>()).results;
  const invoices=(await st(`SELECT i.id,i.card_id,i.month,i.close_date,i.due_date,i.paid_at, COALESCE(SUM(e.amount_cents),0) total_cents
   FROM invoices i LEFT JOIN card_installments ci ON ci.owner=i.owner AND ci.invoice_id=i.id LEFT JOIN entries e ON e.id=ci.entry_id AND e.owner=i.owner AND e.deleted=0
   WHERE i.owner=? AND i.month=? GROUP BY i.id ORDER BY i.due_date`,owner,month).all<Omit<Invoice,'items'>>()).results;
  const items=(await st(`SELECT ci.entry_id,ci.purchase_id,ci.invoice_id,p.title,p.category,e.amount_cents,ci.number,p.installments,p.purchased_on,p.total_cents,
    CASE WHEN EXISTS(SELECT 1 FROM card_installments x JOIN invoices j ON j.owner=x.owner AND j.id=x.invoice_id WHERE x.owner=ci.owner AND x.purchase_id=ci.purchase_id AND j.paid_at IS NOT NULL) THEN 0 ELSE 1 END deletable
    FROM card_installments ci JOIN invoices i ON i.owner=ci.owner AND i.id=ci.invoice_id JOIN card_purchases p ON p.owner=ci.owner AND p.id=ci.purchase_id JOIN entries e ON e.owner=ci.owner AND e.id=ci.entry_id AND e.deleted=0
    WHERE ci.owner=? AND i.month=? ORDER BY p.purchased_on,ci.number`,owner,month).all<Installment&{invoice_id:string}>()).results;
  return json({cards,invoices:invoices.filter(i=>i.total_cents>0).map(i=>({...i,items:items.filter(x=>x.invoice_id===i.id)}))});
 }
 if(path==='/api/cards'&&method==='POST'){
  const v=await body(req),name=typeof v.name==='string'?v.name.trim():'';
  if(!name||name.length>80||!day(v.closing_day)||!day(v.due_day))return reject(400,'Informe nome, fechamento e vencimento (1 a 31).');
  const id=crypto.randomUUID(),r=await st('INSERT OR IGNORE INTO cards(owner,id,name,closing_day,due_day) VALUES(?,?,?,?,?)',owner,id,name,v.closing_day,v.due_day).run();
  if(!r.meta.changes)return reject(409,'Já existe um cartão com este nome.');return json({id},201);
 }
 if(path==='/api/card-purchases'&&method==='POST'){
  const v=await body(req),title=typeof v.title==='string'?v.title.trim():'',count=v.installments,total=v.total_cents,purchased=v.purchased_on,category=v.category;
  if(!title||title.length>120||typeof v.card_id!=='string'||typeof category!=='string'||typeof count!=='number'||!Number.isInteger(count)||count<1||count>36||typeof total!=='number'||!Number.isSafeInteger(total)||total<count||total>100000000000||!validDate(purchased))return reject(400,'Informe os dados da compra e uma quantidade de parcelas válida.');
  const card=await st('SELECT * FROM cards WHERE owner=? AND id=?',owner,v.card_id).first<CardRow>();
  if(!card)return reject(404,'Cartão não encontrado.');
  if(!await st("SELECT id FROM categories WHERE owner=? AND id=? AND kind='expense'",owner,category).first())return reject(400,'Categoria inválida.');
  const id=crypto.randomUUID(),amounts=splitCents(total,count);
  const first=invoiceCycle(purchased,card.closing_day,card.due_day);
  const rows=amounts.map((amount,n)=>({...invoiceCycle(purchased,card.closing_day,card.due_day,n),amount,invoiceId:crypto.randomUUID(),entryId:crypto.randomUUID(),number:n+1}));
  if(rows.some(r=>!validMonth(r.month)))return reject(400,'Compra excede o período suportado.');
  const payload=JSON.stringify(rows);
  // Four atomic D1 statements for all installments. Existing paid invoices
  // cause the trigger to abort the complete batch.
  const statements:Statement[]=[
   st('INSERT INTO card_purchases VALUES(?,?,?,?,?,?,?,?)',owner,id,card.id,title,category,total,purchased,count),
   st(`INSERT OR IGNORE INTO invoices(owner,id,card_id,month,close_date,due_date) SELECT ?,json_extract(value,'$.invoiceId'),?,json_extract(value,'$.month'),json_extract(value,'$.close_date'),json_extract(value,'$.due_date') FROM json_each(?)`,owner,card.id,payload),
   st(`INSERT INTO entries(id,owner,title,kind,category,amount_cents,month,due_date) SELECT json_extract(j.value,'$.entryId'),?,?,'expense',?,json_extract(j.value,'$.amount'),i.month,i.due_date FROM json_each(?) j JOIN invoices i ON i.owner=? AND i.card_id=? AND i.month=json_extract(j.value,'$.month')`,owner,title,category,payload,owner,card.id),
   st(`INSERT INTO card_installments(owner,purchase_id,invoice_id,entry_id,number) SELECT ?,?,i.id,json_extract(j.value,'$.entryId'),json_extract(j.value,'$.number') FROM json_each(?) j JOIN invoices i ON i.owner=? AND i.card_id=? AND i.month=json_extract(j.value,'$.month')`,owner,id,payload,owner,card.id)
  ];
  try{await db.batch(statements)}catch{return reject(409,'Não foi possível registrar a compra. Confira se há uma fatura já paga e tente novamente.')}
  return json({id,month:first.month},201);
 }
 if(method==='DELETE'&&/^\/api\/card-purchases\/[^/]+$/.test(path)){
  const id=path.split('/').pop()!;const p=await st('SELECT id FROM card_purchases WHERE owner=? AND id=?',owner,id).first();
  if(!p)return reject(404,'Compra não encontrada.');
  try{await db.batch([st('UPDATE entries SET deleted=1 WHERE owner=? AND id IN (SELECT entry_id FROM card_installments WHERE owner=? AND purchase_id=?)',owner,owner,id),st('DELETE FROM card_installments WHERE owner=? AND purchase_id=?',owner,id),st('DELETE FROM card_purchases WHERE owner=? AND id=?',owner,id)])}catch{return reject(409,'Não é possível excluir uma compra com parcelas em faturas pagas.')}
  return json({ok:true});
 }
 if(method==='POST'&&/^\/api\/invoices\/[^/]+\/payment$/.test(path)){
  const id=path.split('/')[3],v=await body(req);if(typeof v.paid!=='boolean')return reject(400,'Estado inválido.');
  if(!await st('SELECT id FROM invoices WHERE owner=? AND id=? AND EXISTS(SELECT 1 FROM card_installments WHERE owner=? AND invoice_id=?)',owner,id,owner,id).first())return reject(404,'Fatura não encontrada.');
  const paid=v.paid?localDate():null;
  await db.batch([st('UPDATE invoices SET paid_at=CASE WHEN ? IS NULL THEN NULL ELSE COALESCE(paid_at,?) END WHERE owner=? AND id=?',paid,paid,owner,id),
   st('UPDATE entries SET paid_at=(SELECT paid_at FROM invoices WHERE owner=? AND id=?) WHERE owner=? AND id IN (SELECT entry_id FROM card_installments WHERE owner=? AND invoice_id=?)',owner,id,owner,owner,id)]);
  return json({ok:true});
 }
 return reject(404,'Não encontrado.');
}
