import {DatabaseSync} from 'node:sqlite';
import type {Database,Statement} from '../worker/api.ts';
export function adapter(sql:DatabaseSync):Database{
 const prepare=(query:string,values:unknown[]=[]):Statement=>({
  bind:(...args:unknown[])=>prepare(query,args),
  async first<T>(){return (sql.prepare(query).get(...values as never[])??null) as T|null},
  async all<T>(){return {results:sql.prepare(query).all(...values as never[]) as T[]}},
  async run(){return {meta:{changes:Number(sql.prepare(query).run(...values as never[]).changes)}}}
 });
 return {prepare,async batch(stmts){if(!stmts.length)throw new Error('No SQL statements detected.');sql.exec('BEGIN');try{const result=[];for(const s of stmts)result.push(await s.run());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}}
}
