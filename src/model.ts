export type Kind='income'|'expense';
export type Category={id:string;name:string;kind:Kind};
export type Entry={id:string;title:string;kind:Kind;category:string;amount_cents:number;month:string;due_date:string;paid_at:string|null;rule_id:string|null;variable:number;card_id?:string|null;invoice_id?:string|null;installment_number?:number|null;installment_count?:number|null};
export type Rule={id:string;title:string;kind:Kind;category:string;amount_cents:number;start_month:string;day:number;variable:number;end_month:string|null};
export const defaults:Category[]=[
 ...['Salário','Freelance','Outras entradas'].map((name,i)=>({id:'income-'+i,name,kind:'income' as const})),
 ...['Moradia','Alimentação','Transporte','Saúde','Educação','Lazer','Assinaturas','Outras despesas'].map((name,i)=>({id:'expense-'+i,name,kind:'expense' as const}))
];
export const formatBRL=(cents:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
export function parseCents(value:string){const s=value.trim().replace(/^R\$\s*/,'');if(!/^\d+(?:[,.]\d{1,2})?$/.test(s))return null;const [whole,fraction='']=s.split(/[,.]/);const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));return Number.isSafeInteger(n)&&n>0&&n<=100000000000?n:null}
export function localDate(now=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)}
export const validMonth=(v:unknown):v is string=>typeof v==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(v);
export function shiftMonth(month:string,n:number){const [y,m]=month.split('-').map(Number);return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7)}
export function dueDate(month:string,day:number){const [y,m]=month.split('-').map(Number);return month+'-'+String(Math.min(day,new Date(Date.UTC(y,m,0)).getUTCDate())).padStart(2,'0')}
export function validDate(v:unknown):v is string{if(typeof v!=='string'||!/^20\d\d-\d\d-\d\d$/.test(v)||!validMonth(v.slice(0,7)))return false;const d=Number(v.slice(-2));return d>=1&&dueDate(v.slice(0,7),d)===v}
export function summarize(entries:Entry[]){
 const total=(kind:Kind,paid=false)=>entries.filter(e=>e.kind===kind&&(!paid||e.paid_at)).reduce((s,e)=>s+e.amount_cents,0);
 const income=total('income'),expense=total('expense'),received=total('income',true),paid=total('expense',true);
 return {income,expense,received,paid,current:received-paid,forecast:income-expense,unpaid:expense-paid};
}

export type Card={id:string;name:string;closing_day:number;due_day:number};
export type Installment={entry_id:string;purchase_id:string;title:string;category:string;amount_cents:number;number:number;installments:number;purchased_on:string;total_cents:number;deletable:number};
export type Invoice={id:string;card_id:string;month:string;close_date:string;due_date:string;paid_at:string|null;total_cents:number;items:Installment[]};
export type CardMonth={cards:Card[];invoices:Invoice[]};
export function invoiceCycle(purchasedOn:string,closeDay:number,dueDay:number,offset=0){
 const purchaseMonth=purchasedOn.slice(0,7);
 // A purchase on the closing date goes to the next cycle (conservative default).
 const closeMonth=shiftMonth(purchaseMonth,(purchasedOn>=dueDate(purchaseMonth,closeDay)?1:0)+offset);
 const close_date=dueDate(closeMonth,closeDay);
 const month=dueDay<=closeDay?shiftMonth(closeMonth,1):closeMonth;
 // When both configured days clamp to month-end, close and due can coincide.
 // Retain one invoice per month; no skipping or duplicate installments.
 return {month,close_date,due_date:dueDate(month,dueDay)};
}
export function splitCents(total:number,count:number){if(!Number.isSafeInteger(total)||!Number.isInteger(count)||count<1||count>36||total<count)throw new Error('Parcelas inválidas.');const base=Math.floor(total/count),extra=total%count;return Array.from({length:count},(_,i)=>base+(i<extra?1:0))}
