import {sendReminders} from './push-reminders.ts';
import {createRemoteJWKSet,jwtVerify} from 'jose';
import {handleApi,reject,type Env} from './api.ts';
const keys=new Map<string,ReturnType<typeof createRemoteJWKSet>>();
export default {async fetch(req:Request,env:Env):Promise<Response>{
 if(!new URL(req.url).pathname.startsWith('/api/'))return env.ASSETS?.fetch(req)??new Response('Not found',{status:404});
 const team=env.ACCESS_TEAM_DOMAIN?.trim().replace(/\/$/,''),aud=env.ACCESS_AUD?.trim();
 if(!team||!aud||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(team))return reject(503,'Configure o login do Financial.');
 const token=req.headers.get('Cf-Access-Jwt-Assertion');if(!token)return reject(401,'Entre pelo endereço protegido.');
 try{
  let jwks=keys.get(team);if(!jwks){jwks=createRemoteJWKSet(new URL(team+'/cdn-cgi/access/certs'));keys.set(team,jwks)}
  const {payload}=await jwtVerify(token,jwks,{issuer:team,audience:aud,algorithms:['RS256'],requiredClaims:['exp','iat','sub','email']});
  const email=typeof payload.email==='string'?payload.email.toLowerCase().trim():'';if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reject(403,'Conta inválida.');
  return handleApi(req,env,{email,displayName:email.split('@')[0]});
 }catch{return reject(401,'Sessão inválida ou expirada. Entre novamente.')}
},async scheduled(controller:{scheduledTime:number},env:Env){await sendReminders(env.DB,new Date(controller.scheduledTime),{title:'Financial',origin:'https://financial.marcelobiondo.com.br'})}}
