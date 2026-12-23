import {encryptNotification,vapidHeaders} from '@block65/webcrypto-web-push';
import type {Database} from './api.ts';

export type PushOptions = { title:string; origin:string };
export type Subscription = { endpoint:string; p256dh:string; auth:string; owner:string };
export type PushMessage = {title:string;body:string;url:string;tag:string};
type Vapid = {publicKey:string;privateKey:string};
type JsonBody = Record<string,unknown>;
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const error=(message:string,status:number)=>reply({error:message},status);
const b64url=/^[A-Za-z0-9_-]+$/;
function toB64(value:Uint8Array){return btoa(String.fromCharCode(...value)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function fromB64(value:string){return Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))}
// Do not let subscriptions become an arbitrary outbound HTTP/SSRF primitive.
export function validEndpoint(value:unknown):value is string {
 if(typeof value!=='string'||value.length>2048)return false;
 try{
  const u=new URL(value);
  const allowed=u.hostname==='fcm.googleapis.com'||u.hostname==='web.push.apple.com'||u.hostname==='updates.push.services.mozilla.com'||u.hostname==='push.services.mozilla.com'||u.hostname==='wns2-par02p.notify.windows.com'||/^[a-z0-9-]+\.notify\.windows\.com$/.test(u.hostname);
  return allowed&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length>1&&u.href===value;
 }catch{return false}
}
export async function validSubscription(raw:JsonBody):Promise<Omit<Subscription,'owner'>|null>{
 const {endpoint,keys}=raw;
 if(!validEndpoint(endpoint)||!keys||typeof keys!=='object')return null;
 const {p256dh,auth}=keys as Record<string,unknown>;
 if(typeof p256dh!=='string'||typeof auth!=='string'||p256dh.length!==87||auth.length!==22||!b64url.test(p256dh)||!b64url.test(auth))return null;
 try{
  const pub=fromB64(p256dh);
  if(pub.length!==65||pub[0]!==4||fromB64(auth).length!==16)return null;
  await crypto.subtle.importKey('raw',pub,{name:'ECDH',namedCurve:'P-256'},false,[]);
 }catch{return null}
 return {endpoint,p256dh,auth};
}
export async function vapidKeys(db:Database):Promise<Vapid>{
 const read=()=>db.prepare('SELECT public_key AS publicKey,private_key AS privateKey FROM push_vapid WHERE id=1').first<Vapid>();
 let keys=await read();
 if(!keys){
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const priv=await crypto.subtle.exportKey('jwk',pair.privateKey);
  const fresh={publicKey:toB64(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey))),privateKey:priv.d!};
  // The first authenticated access initializes it; concurrent requests reuse the winner.
  await db.prepare('INSERT OR IGNORE INTO push_vapid(id,public_key,private_key) VALUES(1,?,?)').bind(fresh.publicKey,fresh.privateKey).run();
  keys=await read();
 }
 if(!keys)throw new Error('Push signing identity unavailable');
 return keys;
}
export function testMessage(options:PushOptions):PushMessage {
 return {title:options.title,body:'Tudo certo! As notificações estão funcionando neste dispositivo.',url:'/',tag:'push-test'};
}
// Keep logs useful but never include endpoint URLs, user identities, auth secrets or JWTs.
const workerFetch:typeof fetch=(input,init)=>globalThis.fetch(input,init);
class PushSendError extends Error {
 readonly code:'prepare'|'transport'|'timeout';
 constructor(code:'prepare'|'transport'|'timeout'){super(code);this.code=code}
}
export async function sendPush(sub:Subscription,keys:Vapid,message:PushMessage,options:PushOptions,transport:typeof fetch=workerFetch):Promise<number>{
 if(!validEndpoint(sub.endpoint))return 410;
 const provider=new URL(sub.endpoint).hostname;
 let body:Uint8Array<ArrayBuffer>,headers:Headers;
 try{
  // RFC 8291/8292 using native Web Crypto rather than Node's PEM/OpenSSL compatibility layer.
  // Keep the existing VAPID key format, so already subscribed devices remain valid.
  const subscription={endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth},expirationTime:null};
  const signed=await vapidHeaders(subscription,{subject:options.origin,...keys});
  body=new Uint8Array(await encryptNotification(subscription,new TextEncoder().encode(JSON.stringify(message)),{pad:false}));
  headers=new Headers({...signed.headers,'content-encoding':'aes128gcm','content-type':'application/octet-stream',ttl:message.tag==='push-test'?'120':message.tag.startsWith('shared-items-')?'900':'86400',urgency:'normal'});
 }catch(e){
  console.warn('Web Push preparation failed',{provider,name:e instanceof Error?e.name:'Unknown'});
  throw new PushSendError('prepare');
 }
 const signal=AbortSignal.timeout(20000);
 let response:Response;
 try{
  // Manual redirects are supported by Workers and never forward credentials to a new host.
  // The 'error' mode needs a separate compatibility flag and throws before sending.
  response=await transport(sub.endpoint,{method:'POST',headers,body,redirect:'manual',signal});
 }catch(e){
  const code=signal.aborted?'timeout':'transport';
  console.warn('Web Push transport failed',{provider,code,name:e instanceof Error?e.name:'Unknown'});
  throw new PushSendError(code);
 }
 const status=response.status;
 if(status<200||status>=300)console.warn('Web Push rejected',{provider,status});
 // A response is already definitive; cancelling its stream must not turn success into failure.
 try{await response.body?.cancel()}catch{/* best effort */}
 return status;
}
const isGone=(status:number)=>status===404||status===410;
export async function deliverPush(db:Database,sub:Subscription,keys:Vapid,message:PushMessage,options:PushOptions,transport:typeof fetch=workerFetch){
 // Recheck the owner before dispatching: a device can be disabled or reassigned.
 if(!await db.prepare('SELECT endpoint FROM push_subscriptions WHERE endpoint=? AND owner=? AND p256dh=? AND auth=?').bind(sub.endpoint,sub.owner,sub.p256dh,sub.auth).first())return 410;
 const status=await sendPush(sub,keys,message,options,transport);
 if(isGone(status))await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND owner=? AND p256dh=? AND auth=?').bind(sub.endpoint,sub.owner,sub.p256dh,sub.auth).run();
 return status;
}
export async function handlePush(req:Request,db:Database,owner:string,options:PushOptions,readBody:(req:Request)=>Promise<JsonBody>,transport:typeof fetch=workerFetch):Promise<Response>{
 const u=new URL(req.url),path=u.pathname;
 if(path==='/api/push/config'&&req.method==='GET')return reply({publicKey:(await vapidKeys(db)).publicKey});
 if(req.method!=='POST'||req.headers.get('origin')!==u.origin)return error('Origem ou método não autorizado.',403);
 const raw=await readBody(req);
 if(path==='/api/push/enable'){
  const sub=await validSubscription(raw);
  if(!sub)return error('Inscrição de notificação inválida ou não suportada.',400);
  // An existing endpoint may only be reassigned by proving possession of both browser keys.
  const existing=await db.prepare('SELECT owner,p256dh,auth FROM push_subscriptions WHERE endpoint=?').bind(sub.endpoint).first<Subscription>();
  if(existing&&(existing.p256dh!==sub.p256dh||existing.auth!==sub.auth))return error('Inscrição desatualizada. Desative e ative novamente.',409);
  if(existing&&existing.owner!==owner){
   await db.batch([db.prepare('DELETE FROM push_deliveries WHERE endpoint=?').bind(sub.endpoint),
    db.prepare('UPDATE push_subscriptions SET owner=?,created_at=?,last_test_at=NULL WHERE endpoint=? AND p256dh=? AND auth=?').bind(owner,new Date().toISOString(),sub.endpoint,sub.p256dh,sub.auth)]);
  }else if(!existing){
   await db.prepare('INSERT OR IGNORE INTO push_subscriptions(endpoint,owner,p256dh,auth,created_at) VALUES(?,?,?,?,?)').bind(sub.endpoint,owner,sub.p256dh,sub.auth,new Date().toISOString()).run();
  }
  const saved=await db.prepare('SELECT owner FROM push_subscriptions WHERE endpoint=?').bind(sub.endpoint).first<{owner:string}>();
  return saved?.owner===owner?reply({enabled:true}):error('Não foi possível ativar. Tente novamente.',409);
 }
 if(!validEndpoint(raw.endpoint))return error('Inscrição inválida.',400);
 const endpoint=raw.endpoint;
 if(path==='/api/push/status'){
  const row=await db.prepare('SELECT endpoint FROM push_subscriptions WHERE endpoint=? AND owner=?').bind(endpoint,owner).first();
  return reply({enabled:!!row});
 }
 if(path==='/api/push/disable'){
  await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND owner=?').bind(endpoint,owner).run();
  return reply({enabled:false});
 }
 if(path==='/api/push/test'){
  const sub=await db.prepare('SELECT endpoint,owner,p256dh,auth FROM push_subscriptions WHERE endpoint=? AND owner=?').bind(endpoint,owner).first<Subscription>();
  if(!sub)return error('Ative as notificações neste dispositivo primeiro.',409);
  const now=new Date(),limit=new Date(+now-30000).toISOString();
  const reserved=await db.prepare('UPDATE push_subscriptions SET last_test_at=? WHERE endpoint=? AND owner=? AND (last_test_at IS NULL OR last_test_at<=?)').bind(now.toISOString(),endpoint,owner,limit).run();
  if(!reserved.meta.changes)return error('Aguarde 30 segundos antes de enviar outro teste.',429);
  try{
   const status=await deliverPush(db,sub,await vapidKeys(db),testMessage(options),options,transport);
   if(isGone(status))return error('Inscrição expirada. Desative e ative novamente.',410);
   if(status<200||status>=300)return error('O serviço de notificações não aceitou o teste. Tente novamente.',502);
   return reply({sent:true});
  }catch(e){
   if(e instanceof PushSendError){
    const messages={prepare:'Não foi possível preparar a notificação. (PUSH-01)',transport:'Falha na conexão com o serviço de notificações. Tente novamente. (PUSH-02)',timeout:'O serviço de notificações demorou para responder. Tente novamente. (PUSH-03)'};
    return error(messages[e.code],502);
   }
   console.warn('Web Push test failed',{name:e instanceof Error?e.name:'Unknown'});
   return error('Não foi possível enviar o teste. Tente novamente. (PUSH-04)',502);
  }
 }
 return error('Não encontrado.',404);
}
