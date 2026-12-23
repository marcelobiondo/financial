import {deliverPush,vapidKeys,type PushOptions,type Subscription} from './push.ts';
import type {Database} from './api.ts';
import {dueDate,localDate,shiftMonth,type Rule} from '../src/model.ts';
// Cron at 12:00 UTC (09:00 in São Paulo). Materialize this month and the
// next for subscribed users, independent of app visits.
export async function sendReminders(db:Database,now:Date,options:PushOptions,transport?:typeof fetch){
 const today=localDate(now),month=today.slice(0,7),next=shiftMonth(month,1);
 const owners=(await db.prepare('SELECT DISTINCT owner FROM push_subscriptions').all<{owner:string}>()).results;
 for(const {owner} of owners){
  for(const m of [month,next]){
   const rules=(await db.prepare('SELECT * FROM recurring_rules WHERE owner=? AND kind=\'expense\' AND start_month<=? AND (end_month IS NULL OR end_month>=?)').bind(owner,m,m).all<Rule>()).results;
   for(const rule of rules)await db.prepare('INSERT OR IGNORE INTO entries(id,owner,title,kind,category,amount_cents,month,due_date,rule_id,variable) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),owner,rule.title,rule.kind,rule.category,rule.amount_cents,m,dueDate(m,rule.day),rule.id,rule.variable).run();
  }
 }
 const rows=(await db.prepare(`SELECT s.endpoint,s.owner,s.p256dh,s.auth FROM push_subscriptions s WHERE
 EXISTS(SELECT 1 FROM entries e WHERE e.owner=s.owner AND e.kind='expense' AND e.deleted=0 AND e.paid_at IS NULL AND e.due_date BETWEEN ? AND date(?,'+3 days') AND NOT EXISTS(SELECT 1 FROM card_installments ci WHERE ci.entry_id=e.id))
 OR EXISTS(SELECT 1 FROM invoices i WHERE i.owner=s.owner AND i.paid_at IS NULL AND i.due_date BETWEEN ? AND date(?,'+3 days') AND EXISTS(SELECT 1 FROM card_installments ci WHERE ci.owner=i.owner AND ci.invoice_id=i.id))`).bind(today,today,today,today).all<Subscription>()).results;
 if(!rows.length)return {sent:0};
 const keys=await vapidKeys(db),cycle='due-'+today;let sent=0;
 for(const sub of rows){
  // Reserve before sending: repeated cron invocation does not duplicate push.
  const r=await db.prepare('INSERT OR IGNORE INTO push_deliveries(endpoint,cycle,sent_at) VALUES(?,?,?)').bind(sub.endpoint,cycle,now.toISOString()).run();if(!r.meta.changes)continue;
  try{const status=await deliverPush(db,sub,keys,{title:'Financial',body:'Você tem contas com vencimento próximo. Abra o app para conferir.',url:'/?view=notifications',tag:cycle},options,transport);if(status>=200&&status<300)sent++;}catch{console.warn('Financial push delivery failed')}
 }
 await db.prepare("DELETE FROM push_deliveries WHERE sent_at < datetime(?,'-35 days')").bind(now.toISOString()).run();
 return {sent};
}
