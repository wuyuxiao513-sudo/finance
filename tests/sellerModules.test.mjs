import test from 'node:test';import assert from 'node:assert/strict';
import {createSyncManager} from '../server/tiktok-browser.mjs';
test('financial source updates four modules without the obsolete affiliate export',async()=>{
 const calls=[],saved={};const manager=createSyncManager({store:{async update(k,v){saved[k]=v},async read(){return saved}},smart:async()=>({products:[{id:'smart'}]}),orders:async()=>{calls.push('orders');return {count:3,orders:2,settled:1,unsettled:2}}});
 manager.start();await manager.wait();assert.equal(manager.status().status,'completed');assert.deepEqual(Object.keys(manager.status().results),['smart','orders']);assert.deepEqual(calls,['orders']);assert.equal(manager.status().results.orders.settled,1);assert.equal(saved.smart.products.length,1);
});
test('failed financial source is not reported as applied while smart succeeds',async()=>{
 const manager=createSyncManager({store:{async update(){}},smart:async()=>({products:[]}),orders:async()=>{throw Error('财务导出失败')}});manager.start();await manager.wait();assert.equal(manager.status().status,'partial');assert.equal(manager.status().results.orders.ok,false);assert.equal(manager.status().results.smart.ok,true);
});
