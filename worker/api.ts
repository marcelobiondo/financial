import {handleCards} from './cards.ts';
import {handlePush} from './push.ts';
import {defaults,dueDate,localDate,validDate,validMonth,type Category,type Rule,type Entry} from '../src/model.ts';
export interface Statement {bind(...args:unknown[]):Statement;first<T=Record<string,unknown>>():Promise<T|null>;all<T=Record<string,unknown>>():Promise<{results:T[]}>;run():Promise<{meta:{changes?:number}}> }
export interface Database {prepare(sql:string):Statement;batch(statements:Statement[]):Promise<unknown[]>}
export type Env={DB:Database;ACCESS_TEAM_DOMAIN?:string;ACCESS_AUD?:string;ASSETS?:{fetch(req:Request):Promise<Response>}};
export type Identity={email:string;displayName:string};
export const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export const reject=(status:number,error:string)=>json({error},status);
class HttpError extends Error {readonly status:number;constructor(status:number,message:string){super(message);this.status=status}}
function fail(status:number,error:string):never{throw new HttpError(status,error)}
function str(x:unknown,max:number){if(typeof x!=='string'||!x.trim()||x.trim().length>max)fail(400,'Informe um texto válido.');return x.trim()}
async function body(req:Request){if(!req.headers.get('content-type')?.includes('application/json'))fail(415,'Formato inválido.');const reader=req.body?.getReader();if(!reader)fail(400,'Dados ausentes.');const decoder=new TextDecoder();let text='',size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384){await reader.cancel();fail(413,'Dados muito grandes.')}text+=decoder.decode(value,{stream:true})}try{const v=JSON.parse(text+decoder.decode());if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v as Record<string,unknown>}catch{return fail(400,'Dados inválidos.')}}
export async function handleApi(req:Request,env:Env,identity:Identity):Promise<Response>{
 const owner=identity.email,db=env.DB,st=(sql:string,...params:unknown[])=>db.prepare(sql).bind(...params);
 try{
  const url=new URL(req.url),p=url.pathname,m=req.method;
  if(m!=='GET'&&req.headers.get('origin')!==url.origin)return reject(403,'Origem não permitida.');
  if(m==='GET'&&p==='/api/me')return json(identity);
  await st('INSERT OR IGNORE INTO categories(owner,id,name,kind) VALUES '+defaults.map(()=>'(?,?,?,?)').join(','),...defaults.flatMap(c=>[owner,c.id,c.name,c.kind])).run();
  if(p.startsWith('/api/push/'))return await handlePush(req,db,owner,{title:'Financial',origin:'https://financial.marcelobiondo.com.br'},body);
  if(p.startsWith('/api/cards')||p.startsWith('/api/card-purchases')||p.startsWith('/api/invoices'))return await handleCards(req,db,owner,body);
  const materialize=async(month:string)=>{
   const rules=(await st('SELECT * FROM recurring_rules WHERE owner=? AND start_month<=? AND (end_month IS NULL OR end_month>=?)',owner,month,month).all<Rule>()).results;
   for(const rule of rules)await st('INSERT OR IGNORE INTO entries(id,owner,title,kind,category,amount_cents,month,due_date,rule_id,variable) VALUES(?,?,?,?,?,?,?,?,?,?)',crypto.randomUUID(),owner,rule.title,rule.kind,rule.category,rule.amount_cents,month,dueDate(month,rule.day),rule.id,rule.variable).run();
  };
  if(m==='GET'&&p==='/api/month'){
   const month=url.searchParams.get('month');if(!validMonth(month))fail(400,'Mês inválido.');
   await materialize(month);
   const entries=(await st('SELECT e.id,e.title,e.kind,e.category,e.amount_cents,e.month,e.due_date,e.paid_at,e.rule_id,e.variable, i.card_id, ci.invoice_id,ci.number AS installment_number, cp.installments AS installment_count FROM entries e LEFT JOIN card_installments ci ON ci.owner=e.owner AND ci.entry_id=e.id LEFT JOIN invoices i ON i.owner=ci.owner AND i.id=ci.invoice_id LEFT JOIN card_purchases cp ON cp.owner=ci.owner AND cp.id=ci.purchase_id WHERE e.owner=? AND e.month=? AND e.deleted=0 ORDER BY e.due_date,e.id',owner,month).all<Entry>()).results;
   const categories=(await st('SELECT id,name,kind FROM categories WHERE owner=? ORDER BY name',owner).all<Category>()).results;
   return json({entries,categories});
  }
  if(m==='POST'&&p==='/api/categories'){
   const v=await body(req),name=str(v.name,70);if(v.kind!=='income'&&v.kind!=='expense')fail(400,'Tipo inválido.');
   const id=crypto.randomUUID();const result=await st('INSERT OR IGNORE INTO categories VALUES(?,?,?,?)',id,owner,name,v.kind).run();
   if(!result.meta.changes)fail(409,'Essa categoria já existe.');return json({id},201);
  }
  if(m==='GET'&&p==='/api/rules')return json((await st('SELECT * FROM recurring_rules WHERE owner=? ORDER BY title',owner).all<Rule>()).results);
  if(m==='POST'&&p==='/api/entries'||m==='PATCH'&&/^\/api\/entries\/[^/]+$/.test(p)){
   const v=await body(req),title=str(v.title,120),kind=v.kind,category=str(v.category,80),amount=v.amount_cents,due=v.due_date;
   if(kind!=='income'&&kind!=='expense')fail(400,'Tipo inválido.');
   if(typeof amount!=='number'||!Number.isSafeInteger(amount)||amount<=0||amount>100000000000)fail(400,'Valor inválido.');
   if(!validDate(due))fail(400,'Data inválida.');
   if(!await st('SELECT id FROM categories WHERE owner=? AND id=? AND kind=?',owner,category,kind).first())fail(400,'Categoria inválida.');
   const month=due.slice(0,7),paid=v.paid===true?localDate():null,variable=v.recurrence==='variable'?1:0;
   if(m==='PATCH'){
    const id=p.split('/').pop()!;
    const old=await st('SELECT * FROM entries WHERE id=? AND owner=? AND deleted=0',id,owner).first<Entry>();if(!old)fail(404,'Movimentação não encontrada.');
    if(await st('SELECT entry_id FROM card_installments WHERE owner=? AND entry_id=?',owner,id).first())fail(409,'Gerencie compras na área de cartões.');
    if(old.rule_id&&month!==old.month)fail(400,'Altere apenas a data dentro do mês desta recorrência.');
    await st('UPDATE entries SET title=?,kind=?,category=?,amount_cents=?,month=?,due_date=?,paid_at=? WHERE id=? AND owner=? AND deleted=0',title,kind,category,amount,month,due,v.paid===true?(old.paid_at??paid):null,id,owner).run();return json({id});
   }
   const recurring=v.recurrence==='fixed'||v.recurrence==='variable';
   const id=crypto.randomUUID(),rule=recurring?crypto.randomUUID():null;
   await db.batch([...(rule?[st('INSERT INTO recurring_rules(id,owner,title,kind,category,amount_cents,start_month,day,variable) VALUES(?,?,?,?,?,?,?,?,?)',rule,owner,title,kind,category,amount,month,Number(due.slice(-2)),variable)]:[]),st('INSERT INTO entries(id,owner,title,kind,category,amount_cents,month,due_date,paid_at,rule_id,variable) VALUES(?,?,?,?,?,?,?,?,?,?,?)',id,owner,title,kind,category,amount,month,due,paid,rule,variable)]);
   return json({id},201);
  }
  if(m==='POST'&&/^\/api\/entries\/[^/]+\/toggle$/.test(p)){
   const id=p.split('/')[3];if(await st('SELECT entry_id FROM card_installments WHERE owner=? AND entry_id=?',owner,id).first())fail(409,'Confirme o pagamento da fatura inteira.');const result=await st('UPDATE entries SET paid_at=CASE WHEN paid_at IS NULL THEN ? ELSE NULL END WHERE id=? AND owner=? AND deleted=0',localDate(),id,owner).run();
   if(!result.meta.changes)fail(404,'Movimentação não encontrada.');return json({ok:true});
  }
  if(m==='DELETE'&&/^\/api\/entries\/[^/]+$/.test(p)){
   const id=p.split('/').pop();if(await st('SELECT entry_id FROM card_installments WHERE owner=? AND entry_id=?',owner,id).first())fail(409,'Exclua a compra na área de cartões.');const result=await st('UPDATE entries SET deleted=1 WHERE id=? AND owner=? AND deleted=0',id,owner).run();if(!result.meta.changes)fail(404,'Movimentação não encontrada.');return json({ok:true});
  }
  if(m==='POST'&&/^\/api\/rules\/[^/]+\/stop$/.test(p)){
   const v=await body(req),month=v.month;if(!validMonth(month))fail(400,'Mês inválido.');const id=p.split('/')[3];
   const rule=await st('SELECT * FROM recurring_rules WHERE owner=? AND id=?',owner,id).first<Rule>();if(!rule)fail(404,'Recorrência não encontrada.');
   if(month<rule.start_month)fail(400,'Mês anterior ao início.');
   await db.batch([st('UPDATE recurring_rules SET end_month=? WHERE owner=? AND id=? AND (end_month IS NULL OR end_month>?)',month,owner,id,month),st('UPDATE entries SET deleted=1 WHERE owner=? AND rule_id=? AND month>? AND paid_at IS NULL',owner,id,month)]);return json({ok:true});
  }
  if(p==='/api/notifications'&&(m==='GET'||m==='POST')){
   const today=localDate(),month=today.slice(0,7);await materialize(month);
   const notices=(await st("WITH due AS (SELECT e.id,e.title,e.due_date FROM entries e WHERE e.owner=? AND e.kind='expense' AND e.deleted=0 AND e.paid_at IS NULL AND NOT EXISTS(SELECT 1 FROM card_installments ci WHERE ci.entry_id=e.id) UNION ALL SELECT i.id,'Fatura · '||c.name,i.due_date FROM invoices i JOIN cards c ON c.owner=i.owner AND c.id=i.card_id WHERE i.owner=? AND i.paid_at IS NULL AND EXISTS(SELECT 1 FROM card_installments ci WHERE ci.owner=i.owner AND ci.invoice_id=i.id)) SELECT d.id,d.title,d.due_date,CASE WHEN r.entry_id IS NULL THEN 0 ELSE 1 END AS read FROM due d LEFT JOIN notification_reads r ON r.owner=? AND r.entry_id=d.id AND r.due_date=d.due_date WHERE d.due_date<=date(?,'+3 days') ORDER BY d.due_date LIMIT 100",owner,owner,owner,today).all<{id:string;title:string;due_date:string;read:number}>()).results;
   if(m==='POST'){
    // D1 rejects empty batches. Only persist unread reminders that still exist.
    const unread=notices.filter(n=>!n.read);
    if(unread.length)await db.batch(unread.map(n=>st('INSERT OR IGNORE INTO notification_reads VALUES(?,?,?)',owner,n.id,n.due_date)));
    return json(notices.map(n=>({...n,read:1})));
   }
   return json(notices);
  }
  return reject(404,'Não encontrado.');
 }catch(e){return e instanceof HttpError?reject(e.status,e.message):reject(500,'Não foi possível concluir. Tente novamente.')}
}
