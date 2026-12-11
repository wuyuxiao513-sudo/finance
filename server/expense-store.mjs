import mysql from 'mysql2/promise';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {unprotectPassword} from './mysql-credentials.mjs';
import {validateMysqlConfig} from './mysql-reports.mjs';
import {validateRows,formatFor} from './expense-workbook.mjs';

export function createExpenseStore(config){
 const pool=mysql.createPool({...config,charset:'utf8mb4',connectionLimit:3,connectTimeout:6000,multipleStatements:false});
 let schema;
 const ready=()=>schema??=(async()=>{
  await pool.query(`CREATE TABLE IF NOT EXISTS finance_expense_entries (kind VARCHAR(16) NOT NULL,expense_id VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,payload JSON NOT NULL,updated_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),PRIMARY KEY(kind,expense_id)) ENGINE=InnoDB`);
 })().catch(error=>{schema=undefined;throw error});
 return {
  async read(kind){formatFor(kind);await ready();const [result]=await pool.execute('SELECT payload FROM finance_expense_entries WHERE kind=? ORDER BY updated_at DESC,expense_id',[kind]);return result.map(row=>typeof row.payload==='string'?JSON.parse(row.payload):row.payload)},
  async save(kind,input){
   const rows=validateRows(kind,input);await ready();const connection=await pool.getConnection();
   try{
    await connection.beginTransaction();
    // Sorting locks avoids conflicting lock order when concurrent batches overlap.
    for(const row of [...rows].sort((a,b)=>a.id.localeCompare(b.id)))await connection.execute('INSERT INTO finance_expense_entries (kind,expense_id,payload) VALUES (?,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)',[kind,row.id,JSON.stringify(row)]);
    await connection.commit();return {count:rows.length};
   }catch(error){await connection.rollback();throw error}finally{connection.release()}
  },
  close:()=>pool.end(),
 };
}
export function localExpenseStore(root){
 let engine,loading;
 const ready=()=>loading??=(async()=>{
  const saved=JSON.parse(await readFile(join(root,'.local','mysql-config.json'),'utf8'));
  const password=await unprotectPassword(saved.passwordEncrypted);
  engine=createExpenseStore({...validateMysqlConfig({...saved,password}),serverPublicKey:saved.serverPublicKey});return engine;
 })().catch(error=>{loading=undefined;throw error});
 return {read:async kind=>(await ready()).read(kind),save:async(kind,rows)=>(await ready()).save(kind,rows),close:async()=>{await engine?.close()}};
}
