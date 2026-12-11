import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {protectPassword,unprotectPassword} from './mysql-credentials.mjs';
import {validateMysqlConfig,initializeMysql,createMysqlStore} from './mysql-reports.mjs';

export function persistentReportStore(root,local){
 const configFile=join(root,'.local','mysql-config.json');let saved,engine,loading,configuring=false;
 const load=()=>loading??=(async()=>{try{saved=JSON.parse(await readFile(configFile,'utf8'));const password=await unprotectPassword(saved.passwordEncrypted);engine=createMysqlStore({...validateMysqlConfig({...saved,password}),serverPublicKey:saved.serverPublicKey})}catch(error){if(error.code==='ENOENT'){saved=null;return}throw Error('MySQL 配置无法读取，请在本机重新填写数据库配置。')}})();
 const ready=async()=>{await load();if(configuring)throw Error('正在连接并迁移数据库，请等待完成。');if(!engine)throw Error('请先连接 MySQL 并迁移现有数据，再获取最新数据。');await engine.ping()};
 const status=async()=>{try{await load();if(!engine)return {mode:'file',connected:false,database:'finance_v2',host:'127.0.0.1',port:3306,user:'root',message:'现有数据仍在本地文件，等待连接 MySQL。'};await engine.ping();return {mode:'mysql',connected:true,database:'finance_v2',host:'127.0.0.1',port:saved.port,user:saved.user,message:'已连接 MySQL，获取的数据会自动写入 finance_v2。',...await engine.stats()}}catch(error){return {mode:'mysql',connected:false,database:'finance_v2',host:'127.0.0.1',port:saved?.port||3306,user:saved?.user||'root',message:error.message}}};
 const configure=async input=>{
  if(configuring)throw Error('正在连接数据库，请勿重复提交。');configuring=true;let candidate;
  try{
   const config=validateMysqlConfig(input),passwordEncrypted=await protectPassword(config.password);
   // Trust the public key from the installed local MySQL service, never a key fetched over the network.
   const keyFile=process.env.FINANCE_MYSQL_PUBLIC_KEY_FILE||join(process.env.ProgramFiles||'C:\\Program Files','MySQL','MySQL Server 9.5','data','public_key.pem');
   try{config.serverPublicKey=await readFile(keyFile,'utf8')}catch{throw Error('无法读取本机 MySQL 服务的公钥文件，请检查 MySQL 安装目录。')}
   candidate=await initializeMysql(config);
   // Existing database records always win; retries never replace them with stale file snapshots.
   await candidate.migrate(await local.read());
   const counts=await candidate.stats();
   const next={host:config.host,port:config.port,user:config.user,database:config.database,passwordEncrypted,serverPublicKey:config.serverPublicKey};
   await mkdir(join(root,'.local'),{recursive:true});await writeFile(configFile+'.tmp',JSON.stringify(next,null,2));await rename(configFile+'.tmp',configFile);
   const previous=engine;engine=candidate;candidate=null;saved=next;loading=Promise.resolve();await previous?.close();
   return {connected:true,database:'finance_v2',message:'MySQL 已连接，现有报表迁移完成。本地原文件保留为备份。',...counts};
  }finally{await candidate?.close();configuring=false}
 };
 return {status,configure,ready,isConfiguring:()=>configuring,read:async()=>{await load();return engine?engine.read():local.read()},update:async(key,value)=>{await ready();return engine.update(key,value)},close:async()=>{await engine?.close()}};
}
