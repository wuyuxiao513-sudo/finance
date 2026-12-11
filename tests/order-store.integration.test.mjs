import test from 'node:test';import assert from 'node:assert/strict';import mysql from 'mysql2/promise';import {createOrderStore} from '../server/order-store.mjs';
test('SKU costs persist across import, reimport, status transition and reconnect',{skip:process.env.FINANCE_TEST_MYSQL_PORT!=='13306'},async()=>{
 const config={host:'127.0.0.1',port:13306,user:'root',password:'',database:'finance_order_fixture'};
 const admin=await mysql.createConnection({...config,database:undefined});await admin.query('CREATE DATABASE IF NOT EXISTS finance_order_fixture');await admin.changeUser({database:config.database});for(const t of ['finance_order_reports','finance_sku_costs','finance_order_imports'])await admin.query('DROP TABLE IF EXISTS '+t);
 let store=createOrderStore(config);const row={id:'["123","456"]',orderId:'123',sku:'456',date:'2026-12-09',statementDate:'2026-12-09',status:'unsettled',currency:'EUR',quantity:3,receipt:100,payment:200};const report={kind:'unsettled',rows:[row],lines:[row],source:{scope:{start:'2026-12-01',end:'2026-12-09'}}};
 try{await store.save(report);await store.setCost({sku:'456',cents:1234,currency:'CNY'});await store.save(report);let saved=await store.read();assert.equal(saved.goods.length,1);assert.equal(saved.goods[0].cost,3702);assert.equal(saved.reports.unsettled.rows[0].receipt,100);
 const settled={...row,status:'settled'};await store.save({...report,kind:'settled',rows:[settled],lines:[settled]});saved=await store.read();assert.equal(saved.goods.length,1);assert.equal(saved.goods[0].status,'settled');assert.equal(saved.goods[0].cost,3702);
 await assert.rejects(store.setCost({sku:'456',cents:-1,currency:'CNY'}));await store.close();store=createOrderStore(config);assert.equal((await store.read()).goods[0].unitCost,1234);
 await assert.rejects(store.save({...report,source:{}}));assert.equal((await store.read()).goods[0].cost,3702);
 await assert.rejects(store.saveMany([{kind:'orders',rows:[{...row,quantity:10}],source:{}},{...report,source:{}}]));assert.equal((await store.read()).reports.orders,undefined);assert.equal((await store.read()).goods[0].quantity,3);
 await store.saveMany([{kind:'orders',rows:[{...row,quantity:4}],source:{}},{...report,kind:'settled',rows:[settled],lines:[settled]}]);assert.equal((await store.read()).goods[0].cost,4936);
 }finally{await store.close();await admin.end()}
});
