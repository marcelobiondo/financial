import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {adapter} from './sqlite-adapter.ts';
import {handleApi} from '../worker/api.ts';
import {localDate} from '../src/model.ts';
import worker from '../worker/index.ts';
function setup(){
 const sql=new DatabaseSync(':memory:');for(const p of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync('migrations/'+p,'utf8'));const env={DB:adapter(sql)};
 const request=(path:string,method='GET',body?:unknown,who='alice@example.test',origin='http://localhost')=>handleApi(new Request('http://localhost/api/'+path,{method,headers:{'content-type':'application/json',origin},body:body===undefined?undefined:JSON.stringify(body)}),env,{email:who,displayName:'Test'});
 return {request,env};
}
const expense={title:'Internet',kind:'expense',category:'expense-0',amount_cents:12990,due_date:'2026-12-31',recurrence:'fixed',paid:true};
test('recorrência idempotente, datas ajustadas, isolamento de usuários, exclusão por ocorrência',async()=>{
 const {request}=setup();const create=await request('entries','POST',expense);assert.equal(create.status,201);const {id}=await create.json();
 const first=await (await request('month?month=2026-12')).json();assert.equal(first.entries.length,1);assert.ok(first.entries[0].paid_at);
 const feb=await (await request('month?month=2027-02')).json();assert.equal(feb.entries.length,1);assert.equal(feb.entries[0].due_date,'2027-02-28');assert.equal(feb.entries[0].paid_at,null);
 assert.equal((await (await request('month?month=2027-02')).json()).entries.length,1);
 assert.equal((await (await request('month?month=2026-12','GET',undefined,'bob@example.test')).json()).entries.length,0);
 assert.equal((await request('entries/'+id+'/toggle','POST',{},'bob@example.test')).status,404);
 assert.equal((await request('entries/'+id,'DELETE',undefined,'bob@example.test')).status,404);
 assert.equal((await request('entries/'+feb.entries[0].id,'DELETE')).status,200);
 assert.equal((await (await request('month?month=2027-02')).json()).entries.length,0);
 const mar=(await (await request('month?month=2027-03')).json()).entries;assert.equal(mar[0].due_date,'2027-03-31');
 assert.equal((await request('rules/'+mar[0].rule_id+'/stop','POST',{month:'2027-01'})).status,200);
 assert.equal((await (await request('month?month=2027-03')).json()).entries.length,0);
});
test('validação de data, categoria, valores e origem',async()=>{const {request}=setup();for(const patch of [{due_date:'2026-02-31'},{amount_cents:1.5},{amount_cents:-1},{category:'income-0'}])assert.equal((await request('entries','POST',{...expense,...patch})).status,400);assert.equal((await request('entries','POST',expense,'alice@example.test','http://evil.test')).status,403)});
test('Worker não libera API sem autenticação configurada',async()=>{const {env}=setup();assert.equal((await worker.fetch(new Request('https://example.test/api/me'),env)).status,503);assert.equal((await worker.fetch(new Request('https://example.test/api/me'),{...env,ACCESS_TEAM_DOMAIN:'https://test.cloudflareaccess.com',ACCESS_AUD:'aud'})).status,401)});
test('categoria personalizada e alteração de status',async()=>{const {request}=setup();const r=await request('categories','POST',{kind:'expense',name:'Carro'});assert.equal(r.status,201);const {id:category}=await r.json();const c=await request('entries','POST',{...expense,category,recurrence:'none',paid:false});const {id}=await c.json();assert.equal((await request('entries/'+id+'/toggle','POST',{})).status,200);const data=await(await request('month?month=2026-12')).json();assert.ok(data.entries[0].paid_at);assert.equal(data.categories.find((c:Record<string,unknown>)=>c.id===category).name,'Carro')});

test('cartão: fatura, parcelamento exato, saldo sem duplicação, isolamento e pagamento',async()=>{
 const {request}=setup();
 const cr=await request('cards','POST',{name:'Cartão teste',closing_day:20,due_day:5});assert.equal(cr.status,201);const {id:card_id}=await cr.json();
 const payload={card_id,title:'Mercado',category:'expense-1',total_cents:10001,purchased_on:'2026-12-20',installments:3};
 const r=await request('card-purchases','POST',payload);assert.equal(r.status,201);const {id,month}=await r.json();assert.equal(month,'2027-02');
 const invoices=[];let total=0;
 for(const m of ['2027-02','2027-03','2027-04']){
  const data=await(await request('cards?month='+m)).json();assert.equal(data.invoices.length,1);const invoice=data.invoices[0];invoices.push(invoice);total+=invoice.total_cents;
  const entries=await(await request('month?month='+m)).json();assert.equal(entries.entries.length,1);assert.equal(entries.entries[0].amount_cents,invoice.total_cents);
  assert.equal(entries.entries[0].invoice_id,invoice.id);
 }
 assert.equal(total,10001);assert.deepEqual(invoices.map(i=>i.total_cents),[3334,3334,3333]);
 assert.equal((await(await request('cards?month=2027-02','GET',undefined,'bob@example.test')).json()).cards.length,0);
 assert.equal((await request('card-purchases','POST',payload,'bob@example.test')).status,404);
 assert.equal((await request('invoices/'+invoices[0].id+'/payment','POST',{paid:true},'bob@example.test')).status,404);
 assert.equal((await request('entries/'+invoices[0].items[0].entry_id+'/toggle','POST',{})).status,409);
 assert.equal((await request('invoices/'+invoices[0].id+'/payment','POST',{paid:true})).status,200);
 const paid=await(await request('month?month=2027-02')).json();assert.ok(paid.entries[0].paid_at);
 const next=await(await request('month?month=2027-03')).json();assert.equal(next.entries[0].paid_at,null);
 assert.equal((await request('card-purchases/'+id,'DELETE')).status,409);
 const rejected=await request('card-purchases','POST',{...payload,title:'Extra'});assert.equal(rejected.status,409);
 assert.equal((await(await request('month?month=2027-02')).json()).entries.length,1);
 assert.equal((await request('invoices/'+invoices[0].id+'/payment','POST',{paid:false})).status,200);
 assert.equal((await request('card-purchases/'+id,'DELETE')).status,200);
 assert.equal((await(await request('month?month=2027-04')).json()).entries.length,0);
});

test('central vazia abre sem executar um lote D1 sem instruções',async()=>{
 const {request}=setup();
 const response=await request('notifications','POST');
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),[]);
 assert.deepEqual(await (await request('notifications')).json(),[]);
});

test('notificações marcam somente lembretes elegíveis do usuário e são idempotentes',async()=>{
 const {request}=setup();
 const due_date=localDate();
 const payload={...expense,due_date,recurrence:'none',paid:false};
 const first=await request('entries','POST',payload);
 assert.equal(first.status,201);
 const {id}=await first.json();
 assert.equal((await request('entries','POST',{...payload,title:'Outra conta',paid:true})).status,201);
 assert.equal((await request('entries','POST',{...payload,title:'Recebimento',kind:'income',category:'income-0'})).status,201);
 assert.equal((await request('entries','POST',payload,'bob@example.test')).status,201);
 const before=await (await request('notifications')).json();
 assert.equal(before.length,1);
 assert.equal(before[0].id,id);
 assert.equal(before[0].read,0);
 const marked=await request('notifications','POST');
 assert.equal(marked.status,200);
 assert.deepEqual(await marked.json(),[{...before[0],read:1}]);
 assert.equal((await (await request('notifications')).json())[0].read,1);
 const reopened=await request('notifications','POST');
 assert.equal(reopened.status,200);
 assert.equal((await reopened.json())[0].read,1);
 const other=await (await request('notifications','GET',undefined,'bob@example.test')).json();
 assert.equal(other.length,1);
 assert.equal(other[0].read,0);
 assert.equal((await request('entries/'+id+'/toggle','POST')).status,200);
 const noPending=await request('notifications','POST');
 assert.equal(noPending.status,200);
 assert.deepEqual(await noPending.json(),[]);
});
