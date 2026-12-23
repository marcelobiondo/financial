import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCents,shiftMonth,dueDate,validDate,summarize,type Entry} from '../src/model.ts';
test('centavos inteiros e valores inválidos',()=>{assert.equal(parseCents('10,99'),1099);assert.equal(parseCents('1.2'),120);assert.equal(parseCents('0'),null);assert.equal(parseCents('1,999'),null);assert.equal(parseCents('-10'),null)});
test('meses e ajuste de vencimento no último dia',()=>{assert.equal(shiftMonth('2026-12',1),'2027-01');assert.equal(dueDate('2027-02',31),'2027-02-28');assert.equal(dueDate('2028-02',31),'2028-02-29');assert.equal(validDate('2027-02-31'),false);assert.equal(validDate('2028-02-29'),true)});
test('saldo do mês independente e previsões',()=>{const e=(kind:'income'|'expense',amount_cents:number,paid_at:string|null):Entry=>({id:'a',title:'x',kind,category:'x',amount_cents,month:'2026-12',due_date:'2026-12-01',paid_at,rule_id:null,variable:0});assert.deepEqual(summarize([e('income',10000,'2026-12-01'),e('expense',2000,'2026-12-01'),e('expense',3000,null),e('income',4000,null)]),{income:14000,expense:5000,received:10000,paid:2000,current:8000,forecast:9000,unpaid:3000});assert.equal(summarize([]).current,0)});
import {invoiceCycle,splitCents} from '../src/model.ts';
test('fechamento inclusivo e ciclos consecutivos sem perda de centavos',()=>{
 assert.deepEqual(invoiceCycle('2026-12-19',20,5),{month:'2027-01',close_date:'2026-12-20',due_date:'2027-01-05'});
 assert.deepEqual(invoiceCycle('2026-12-20',20,5),{month:'2027-02',close_date:'2027-01-20',due_date:'2027-02-05'});
 assert.equal(invoiceCycle('2027-01-28',30,31,1).month,'2027-02');
 assert.deepEqual(splitCents(10001,3),[3334,3334,3333]);assert.throws(()=>splitCents(2,3));
});
