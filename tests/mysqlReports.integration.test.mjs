import test from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import {initializeMysql,createMysqlStore,validateMysqlConfig,mysqlError} from '../server/mysql-reports.mjs';
import {protectPassword,unprotectPassword} from '../server/mysql-credentials.mjs';
test('MySQL configuration is local-only and error messages never disclose credentials',()=>{
 assert.throws(()=>validateMysqlConfig({host:'remote.example',user:'root',password:'secret'}));assert.throws(()=>validateMysqlConfig({database:'other',password:'secret'}));assert.throws(()=>validateMysqlConfig({port:0,password:''}));
 assert.equal(validateMysqlConfig({password:''}).database,'finance_v2');assert.ok(!mysqlError({code:'ER_ACCESS_DENIED_ERROR',message:'secret'}).message.includes('secret'));
});
test('Windows credential protection roundtrips without storing plaintext', {skip:process.platform!=='win32'},async()=>{
 const password='fixture-only-密钥-9!';const encrypted=await protectPassword(password);assert.ok(!encrypted.includes(password));assert.equal(await unprotectPassword(encrypted),password);
});
test('real MySQL migration, current views, decimal precision, idempotence, rollback and reconnect', {skip:process.env.FINANCE_TEST_MYSQL_PORT!=='13306'},async()=>{
 const config=validateMysqlConfig({port:13306,user:'root',password:''});let store=await initializeMysql(config);
 const connection=await mysql.createConnection(config);
 const sample={affiliate:{source:{currency:'EUR',label:'fixture'},rows:[{id:'a',order_id:'577008126676147175',sku_id:'1729974270816590128',creator:'作者🌸',date:'2026-12-09',settlement_date:'2026-12-09',status:'settled',currency:'EUR',amount:'0.10'},{id:'b',order_id:'577008126676147175',sku_id:'1729974270816590130',creator:'作者🌸',date:'2026-12-09',settlement_date:'',status:'pending',currency:'EUR',amount:'0.20'}]},smart:{currency:'EUR',start:'2026-12-01',end:'2026-12-08',capturedAt:'2026-12-09T11:00:00.000Z',updatedText:'fixture',roi:0,gmv:0,cost:0,rate:0,products:[{id:'1729910121106348336',name:'商品🌸',category:'Beauty',gmv:553.8,orders:17,newCustomers:17}]}};
 try{
  assert.deepEqual(await store.migrate(sample),sample);
  const [[totals]]=await connection.query('SELECT COUNT(*) count,SUM(commission_amount) amount FROM tiktok_current_affiliate_orders');assert.equal(totals.count,2);assert.equal(totals.amount,'0.30');
  const [[line]]=await connection.query('SELECT order_id,creator FROM tiktok_current_affiliate_orders ORDER BY line_no LIMIT 1');assert.equal(line.order_id,sample.affiliate.rows[0].order_id);assert.equal(line.creator,'作者🌸');
  await store.migrate({affiliate:{...sample.affiliate,rows:[]}});assert.deepEqual((await store.read()).affiliate,sample.affiliate);
  await store.update('affiliate',sample.affiliate);const [[versions]]=await connection.query('SELECT COUNT(*) count FROM tiktok_report_versions');assert.equal(versions.count,2);
  const broken={...sample.affiliate,rows:[...sample.affiliate.rows,{...sample.affiliate.rows[0],amount:'not-a-number'}]};await assert.rejects(store.update('affiliate',broken));assert.deepEqual((await store.read()).affiliate,sample.affiliate);
  const [[afterRollback]]=await connection.query('SELECT COUNT(*) count FROM tiktok_report_versions');assert.equal(afterRollback.count,2);
  const next={...sample.affiliate,rows:sample.affiliate.rows.map(r=>({...r,amount:'0.30'}))};await store.update('affiliate',next);
  const [[updated]]=await connection.query('SELECT COUNT(*) count,SUM(commission_amount) amount FROM tiktok_current_affiliate_orders');assert.equal(updated.count,2);assert.equal(updated.amount,'0.60');
  const [[metrics]]=await connection.query('SELECT gmv,promotion_cost FROM tiktok_current_smart_metrics');assert.equal(metrics.gmv,'0.00');assert.equal(metrics.promotion_cost,'0.00');
  const [[product]]=await connection.query('SELECT gmv FROM tiktok_current_smart_products');assert.equal(product.gmv,'553.80');
  await store.close();store=createMysqlStore(config);assert.deepEqual((await store.read()).affiliate,next);assert.equal((await store.stats()).smartProducts,1);
 }finally{await store.close();await connection.end()}
});
