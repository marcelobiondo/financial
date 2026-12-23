import {defineConfig} from 'vite';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {adapter} from './tests/sqlite-adapter.ts';
import {handleApi} from './worker/api.ts';
export default defineConfig({resolve:{alias:{'~@ibm/plex':resolve('node_modules/@ibm/plex')}},plugins:[{name:'financial-local-api',configureServer(server){
 mkdirSync('.local',{recursive:true});const sqlite=new DatabaseSync('.local/financial.sqlite');for(const p of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('migrations/'+p,'utf8'));
 const env={DB:adapter(sqlite)};
 server.middlewares.use(async(req,res,next)=>{
  if(!req.url?.startsWith('/api/'))return next();
  const chunks:Buffer[]=[];for await(const chunk of req)chunks.push(Buffer.from(chunk));
  const base='http://'+req.headers.host;const headers=new Headers();for(const [key,value] of Object.entries(req.headers))if(value)headers.set(key,Array.isArray(value)?value.join(','):value);
  const r=await handleApi(new Request(base+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method||'GET')?undefined:Buffer.concat(chunks)}),env,{email:'demo@example.test',displayName:'Demo'});
  res.statusCode=r.status;r.headers.forEach((v,k)=>res.setHeader(k,v));res.end(await r.text());
 });
}}]});
