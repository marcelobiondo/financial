import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {adapter} from './sqlite-adapter.ts';
import {handleApi} from '../worker/api.ts';
import worker from '../worker/index.ts';
function setup(){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync('migrations/0001_initial.sql','utf8'));const env={DB:adapter(sql)};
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
