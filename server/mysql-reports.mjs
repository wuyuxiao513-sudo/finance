import mysql from 'mysql2/promise';
import {randomUUID,createHash} from 'node:crypto';

export function validateMysqlConfig(value){
 const port=Number(value?.port??3306),user=String(value?.user??'root').trim();
 if(!Number.isInteger(port)||port<1||port>65535||!user||user.length>32||/[\0\r\n]/.test(user)||typeof value?.password!=='string'||value.password.length>4096)throw Error('请填写有效的 MySQL 用户名、端口和密码。');
 if(value.host&&!['127.0.0.1','localhost'].includes(value.host))throw Error('本次仅配置本机 MySQL。');
 if(value.database&&value.database!=='finance_v2')throw Error('本次使用 finance_v2 数据库。');
 return {host:'127.0.0.1',port,user,password:value.password,database:'finance_v2'};
}
export function mysqlError(error){
 if(['ER_ACCESS_DENIED_ERROR','ER_DBACCESS_DENIED_ERROR','ER_TABLEACCESS_DENIED_ERROR','ER_SPECIFIC_ACCESS_DENIED_ERROR'].includes(error?.code))return Error('MySQL 认证或权限不足，请核对用户名、密码及 finance_v2 的建库和读写权限。');
 if(['ECONNREFUSED','ETIMEDOUT','PROTOCOL_CONNECTION_LOST','ECONNRESET'].includes(error?.code))return Error('无法连接本机 MySQL，请检查服务状态和端口。数据未改为保存到本地文件。');
 const code=/^[A-Z0-9_]+$/.test(error?.code||'')?error.code:'UNKNOWN';
 return Error(`MySQL 操作失败（${code}），未完成的写入已回滚。请检查数据库连接、磁盘空间和表结构。`);
}
export const schemaStatements=[
 `CREATE TABLE IF NOT EXISTS tiktok_report_versions (id CHAR(36) PRIMARY KEY,report_key VARCHAR(16) NOT NULL,payload_hash CHAR(64) NOT NULL,payload JSON NOT NULL,created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),INDEX idx_report_key(report_key),UNIQUE KEY uq_report_payload(report_key,payload_hash)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS tiktok_report_current (report_key VARCHAR(16) PRIMARY KEY,version_id CHAR(36) NOT NULL,CONSTRAINT fk_current_version FOREIGN KEY(version_id) REFERENCES tiktok_report_versions(id)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS tiktok_affiliate_order_lines (version_id CHAR(36) NOT NULL,line_no INT NOT NULL,order_id VARCHAR(64) NOT NULL,sku_id VARCHAR(64) NOT NULL,creator VARCHAR(255) NOT NULL,order_date DATE NOT NULL,settlement_date DATE NULL,status VARCHAR(24) NOT NULL,currency CHAR(3) NOT NULL,commission_amount DECIMAL(20,2) NOT NULL,PRIMARY KEY(version_id,line_no),INDEX idx_affiliate_order(order_id),CONSTRAINT fk_affiliate_version FOREIGN KEY(version_id) REFERENCES tiktok_report_versions(id)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS tiktok_smart_metrics (version_id CHAR(36) PRIMARY KEY,currency CHAR(3) NOT NULL,period_start DATE NOT NULL,period_end DATE NOT NULL,roi DECIMAL(24,6) NOT NULL,gmv DECIMAL(20,2) NOT NULL,promotion_cost DECIMAL(20,2) NOT NULL,fee_rate DECIMAL(18,6) NOT NULL,captured_at DATETIME(3) NOT NULL,platform_updated_text VARCHAR(512) NOT NULL,CONSTRAINT fk_smart_version FOREIGN KEY(version_id) REFERENCES tiktok_report_versions(id)) ENGINE=InnoDB`,
 `CREATE TABLE IF NOT EXISTS tiktok_smart_products (version_id CHAR(36) NOT NULL,product_id VARCHAR(64) NOT NULL,product_name TEXT NOT NULL,category VARCHAR(512) NOT NULL,gmv DECIMAL(20,2) NOT NULL,order_count BIGINT UNSIGNED NOT NULL,new_customers BIGINT UNSIGNED NOT NULL,PRIMARY KEY(version_id,product_id),CONSTRAINT fk_product_version FOREIGN KEY(version_id) REFERENCES tiktok_report_versions(id)) ENGINE=InnoDB`,
 `CREATE OR REPLACE VIEW tiktok_current_affiliate_orders AS SELECT a.* FROM tiktok_affiliate_order_lines a JOIN tiktok_report_current c ON c.version_id=a.version_id AND c.report_key='affiliate'`,
 `CREATE OR REPLACE VIEW tiktok_current_smart_metrics AS SELECT a.* FROM tiktok_smart_metrics a JOIN tiktok_report_current c ON c.version_id=a.version_id AND c.report_key='smart'`,
 `CREATE OR REPLACE VIEW tiktok_current_smart_products AS SELECT a.* FROM tiktok_smart_products a JOIN tiktok_report_current c ON c.version_id=a.version_id AND c.report_key='smart'`,
];
const connectionOptions=config=>({...config,charset:'utf8mb4',connectTimeout:6000,multipleStatements:false,supportBigNumbers:true,bigNumberStrings:true,dateStrings:true});
export async function initializeMysql(config){
 let connection;
 try{
  const {database,...options}=connectionOptions(config);connection=await mysql.createConnection(options);
  await connection.query('CREATE DATABASE IF NOT EXISTS `finance_v2` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
  await connection.changeUser({database:'finance_v2'});
  for(const sql of schemaStatements)await connection.query(sql);
 }catch(error){throw mysqlError(error)}finally{await connection?.end()}
 return createMysqlStore(config);
}
export function createMysqlStore(config){
 const pool=mysql.createPool({...connectionOptions(config),connectionLimit:3,waitForConnections:true,queueLimit:10});
 async function read(){try{const [rows]=await pool.query('SELECT v.report_key,v.payload FROM tiktok_report_current c JOIN tiktok_report_versions v ON v.id=c.version_id');return Object.fromEntries(rows.map(r=>[r.report_key,typeof r.payload==='string'?JSON.parse(r.payload):r.payload]))}catch(error){throw mysqlError(error)}}
 async function insertVersion(connection,key,value){
  if(!['affiliate','smart','fbt'].includes(key))throw Error('无效的 TikTok 报表类型。');
  if(key==='fbt'&&(!Array.isArray(value.products)||value.total!==value.products.length||!value.shop||value.products.some(p=>!/^\d{10,30}$/.test(p.id)||(p.estimateCents!==null&&(!Number.isSafeInteger(p.estimateCents)||p.estimateCents<0||!p.currency)))))throw Error('商品预计运费报表不完整。');
  const payload=JSON.stringify(value),hash=createHash('sha256').update(payload).digest('hex');
  const [existing]=await connection.execute('SELECT id FROM tiktok_report_versions WHERE report_key=? AND payload_hash=?',[key,hash]);
  let id=existing[0]?.id;
  if(!id){
   id=randomUUID();await connection.execute('INSERT INTO tiktok_report_versions(id,report_key,payload_hash,payload) VALUES(?,?,?,?)',[id,key,hash,payload]);
   if(key==='affiliate'){
    if(!Array.isArray(value.rows))throw Error('联盟报表格式错误。');
    for(let start=0;start<value.rows.length;start+=250){
     const rows=value.rows.slice(start,start+250).map((r,i)=>[id,start+i+1,String(r.order_id),String(r.sku_id??''),r.creator??'',r.date,r.settlement_date||null,r.status,r.currency||value.source.currency,r.amount]);
     await connection.query('INSERT INTO tiktok_affiliate_order_lines(version_id,line_no,order_id,sku_id,creator,order_date,settlement_date,status,currency,commission_amount) VALUES ?',[rows]);
    }
   }else if(key==='smart'){
    const decimal=(v,places=2)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0)throw Error('营销指标无效。');return v.toFixed(places)};
    await connection.execute('INSERT INTO tiktok_smart_metrics(version_id,currency,period_start,period_end,roi,gmv,promotion_cost,fee_rate,captured_at,platform_updated_text) VALUES(?,?,?,?,?,?,?,?,?,?)',[id,value.currency,value.start,value.end,decimal(value.roi,6),decimal(value.gmv),decimal(value.cost),decimal(value.rate,6),new Date(value.capturedAt).toISOString().replace('T',' ').replace('Z',''),value.updatedText||'']);
    for(let start=0;start<value.products.length;start+=250){const rows=value.products.slice(start,start+250).map(p=>[id,String(p.id),p.name,p.category,decimal(p.gmv),p.orders,p.newCustomers]);await connection.query('INSERT INTO tiktok_smart_products(version_id,product_id,product_name,category,gmv,order_count,new_customers) VALUES ?',[rows])}
   }
  }
  await connection.execute('INSERT INTO tiktok_report_current(report_key,version_id) VALUES(?,?) ON DUPLICATE KEY UPDATE version_id=?',[key,id,id]);
 }
 let queue=Promise.resolve();
 const transaction=(values,onlyMissing=false)=>{
  const task=queue.then(async()=>{let connection;try{connection=await pool.getConnection();await connection.beginTransaction();for(const [key,value] of Object.entries(values)){if(!['affiliate','smart','fbt'].includes(key))continue;const [current]=await connection.execute('SELECT version_id FROM tiktok_report_current WHERE report_key=? FOR UPDATE',[key]);if(onlyMissing&&current.length)continue;await insertVersion(connection,key,value)}await connection.commit()}catch(error){await connection?.rollback().catch(()=>{});throw mysqlError(error)}finally{connection?.release()}return read()});queue=task.catch(()=>{});return task;
 };
 return {read,update:(key,value)=>transaction({[key]:value}),migrate:values=>transaction(values,true),ping:async()=>{try{await pool.query('SELECT 1')}catch(error){throw mysqlError(error)}},close:()=>pool.end(),stats:async()=>{const [rows]=await pool.query('SELECT c.report_key,v.created_at FROM tiktok_report_current c JOIN tiktok_report_versions v ON v.id=c.version_id');const [a]=await pool.query('SELECT COUNT(*) AS total FROM tiktok_current_affiliate_orders');const [p]=await pool.query('SELECT COUNT(*) AS total FROM tiktok_current_smart_products');return {modules:rows.map(r=>r.report_key),affiliateRows:Number(a[0].total),smartProducts:Number(p[0].total)}}};
}
