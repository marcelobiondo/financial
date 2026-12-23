export async function api<T>(path:string,method='GET',data?:unknown):Promise<T>{
 const r=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:data===undefined?{}:{'content-type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
 let v;try{v=await r.json()}catch{throw new Error(r.status===401?'Entre novamente.':'Não foi possível conectar ao Financial.')}
 if(!r.ok)throw new Error(v.error||'Não foi possível concluir.');return v as T;
}
