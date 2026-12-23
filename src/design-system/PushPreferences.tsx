import {useEffect,useId,useRef,useState} from 'react';
import {Button,Toggle} from '@carbon/react';
import {Notification as BellIcon} from '@carbon/react/icons';
type Ready={reg:ServiceWorkerRegistration;key:Uint8Array<ArrayBuffer>;sub:PushSubscription|null};
const supported=()=>typeof window!=='undefined'&&window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const isIos=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||((navigator as Navigator&{standalone?:boolean}).standalone===true);
function keyBytes(text:string){return Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))}
async function request<T>(path:string,data?:unknown):Promise<T>{
 const r=await fetch('/api/push/'+path,{method:data===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:data===undefined?undefined:{'content-type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
 const value=await r.json().catch(()=>null);
 if(!r.ok||!value)throw new Error(value?.error||'Não foi possível consultar as notificações. Recarregue o app.');
 return value as T;
}
export function PushPreferences({app,active=true,enabledForUser=true,preview=false}:{app:'financial';active?:boolean;enabledForUser?:boolean;preview?:boolean}){
 const id=useId(),ready=useRef<Ready|null>(null),action=useRef(false);
 const [state,setState]=useState<'loading'|'ready'|'unsupported'|'blocked'|'error'>('loading');
 const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 const description='Receba lembretes de vencimentos neste dispositivo. Valores e descrições financeiras não aparecem no push.';
 useEffect(()=>{
  let alive=true;
  if(!active||preview)return;
  const refresh=async()=>{
   if(action.current)return;
   if(!supported()||(isIos()&&!standalone())){ready.current=null;setState('unsupported');return}
   if(Notification.permission==='denied'){ready.current=null;setEnabled(false);setState('blocked');return}
   if(!enabledForUser){ready.current=null;setState('loading');return}
   try{
    setState('loading');
    // Prepare the worker and public key before the tap, preserving the browser's user gesture for subscribe().
    const reg=await navigator.serviceWorker.getRegistration('/')||await navigator.serviceWorker.register('/sw.js',{scope:'/'});
    const worker=reg.active?reg:await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(new Error('O serviço de notificações ainda não está pronto. Reabra o app.')),12000))]);
    const [config,sub]=await Promise.all([request<{publicKey:string}>('config'),worker.pushManager.getSubscription()]);
    const status=sub?await request<{enabled:boolean}>('status',{endpoint:sub.endpoint}):{enabled:false};
    if(!alive||action.current)return;
    ready.current={reg:worker,key:keyBytes(config.publicKey),sub};
    setEnabled(status.enabled&&Notification.permission==='granted');setState('ready');
   }catch(e){if(alive){ready.current=null;setState('error');setMessage(e instanceof Error?e.message:'Não foi possível preparar as notificações.');setFailed(true)}}
  };
  void refresh();
  const onVisible=()=>{if(document.visibilityState==='visible')void refresh()};
  document.addEventListener('visibilitychange',onVisible);
  return()=>{alive=false;document.removeEventListener('visibilitychange',onVisible)};
 },[active,enabledForUser,preview]);
 async function toggle(next:boolean){
  if(action.current||!ready.current)return;
  const current=ready.current;
  action.current=true;setBusy(true);setMessage('');setFailed(false);
  let created=false;
  try{
   if(next){
    // Called directly from the toggle event: subscribe() requests permission if needed.
    let sub=current.sub;
    if(!sub){sub=await current.reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:current.key});created=true;current.sub=sub}
    const result=await request<{enabled:boolean}>('enable',sub.toJSON());
    setEnabled(result.enabled);setMessage('Notificações ativadas neste dispositivo.');
   }else{
    if(current.sub){
     await request('disable',{endpoint:current.sub.endpoint});
     setEnabled(false);
     try{await current.sub.unsubscribe();current.sub=null}catch{/* server opt-out has already succeeded */}
    }
    setEnabled(false);setMessage('Notificações desativadas neste dispositivo.');
   }
  }catch(e){
   if(created&&current.sub){try{await current.sub.unsubscribe()}catch{}current.sub=null}
   if(Notification.permission==='denied'){setEnabled(false);setState('blocked')}
   setFailed(true);setMessage(e instanceof Error?e.message:'Não foi possível alterar as notificações.');
  }finally{action.current=false;setBusy(false)}
 }
 async function test(){
  const sub=ready.current?.sub;
  if(!sub||!enabled||action.current)return;
  action.current=true;setBusy(true);setMessage('');setFailed(false);
  try{
   await request('test',{endpoint:sub.endpoint});
   setMessage('Teste enviado ao serviço de notificações. Confira sua central de notificações.');
  }catch(e){setFailed(true);setMessage(e instanceof Error?e.message:'Não foi possível enviar o teste.')}
  finally{action.current=false;setBusy(false)}
 }
 if(!active)return null;
 if(preview)return <div className="push-preferences"><p className="push-description">{description}</p><Toggle id={id} labelText="Notificações push" labelA="Desativadas" labelB="Ativadas" toggled={enabled} onToggle={setEnabled}/>{enabled&&<Button kind="tertiary" size="md" renderIcon={BellIcon} onClick={()=>setMessage('Teste simulado no Storybook.')}>Enviar notificação de teste</Button>}{message&&<p className="push-feedback" role="status">{message}</p>}</div>;
 return <div className="push-preferences">
  <p className="push-description">{description}</p>
  <Toggle id={id} labelText="Notificações push" labelA="Desativadas" labelB="Ativadas" toggled={enabled} disabled={busy||state!=='ready'} onToggle={next=>void toggle(next)}/>
  {state==='loading'&&<p className="push-hint" role="status">Verificando disponibilidade…</p>}
  {state==='unsupported'&&<p className="push-hint">{isIos()?'No iPhone/iPad, adicione o app à Tela de Início e abra por lá (iOS 16.4 ou superior).':'Este navegador não oferece notificações push. Abra o aplicativo em um navegador compatível.'}</p>}
  {state==='blocked'&&<p className="push-hint">Permissão bloqueada. Libere as notificações nas configurações do aparelho ou do navegador e reabra o app.</p>}
  {enabled&&state==='ready'&&<Button kind="tertiary" size="md" renderIcon={BellIcon} disabled={busy} onClick={()=>void test()}>Enviar notificação de teste</Button>}
  {message&&<p className={'push-feedback'+(failed?' push-feedback-error':'')} role={failed?'alert':'status'}>{message}</p>}
 </div>;
}
