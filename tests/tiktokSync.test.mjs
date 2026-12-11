import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyncManager,chooseFreshExport,exportCreatedAt} from '../server/tiktok-browser.mjs';
test('sync is single-flight across repeated clicks and updates both modules exactly once',async()=>{
 let release;const gate=new Promise(r=>{release=r}),writes=[],calls=[];
 const manager=createSyncManager({store:{async update(k,v){writes.push([k,v])}},smart:async()=>{calls.push('smart');await gate;return {cost:0}},affiliate:async progress=>{calls.push('affiliate');progress('exporting');return {rows:[1]}}});
 const first=manager.start(),second=manager.start();assert.equal(first.id,second.id);assert.equal(first.status,'running');release();await manager.wait();assert.equal(manager.status().status,'completed');assert.deepEqual(calls,['smart','affiliate']);assert.deepEqual(writes,[['smart',{cost:0}],['affiliate',{rows:[1]}]]);
 const snapshot=manager.status();snapshot.results.smart.ok=false;assert.equal(manager.status().results.smart.ok,true);
});
test('failed extraction or persistence preserves previous module and reports partial results honestly',async()=>{
 const values={smart:{cost:8},affiliate:{rows:['old']}},manager=createSyncManager({store:{async update(k,v){values[k]=v}},smart:async()=>({cost:0}),affiliate:async()=>{throw Error('登录已过期')}});
 manager.start();await manager.wait();assert.equal(manager.status().status,'partial');assert.deepEqual(values,{smart:{cost:0},affiliate:{rows:['old']}});assert.equal(manager.status().results.affiliate.error,'登录已过期');
 const failed=createSyncManager({store:{async update(){throw Error('disk full')}},smart:async()=>({}),affiliate:async()=>{throw Error('closed')}});failed.start();await failed.wait();assert.equal(failed.status().status,'failed');assert.ok(failed.status().finishedAt);
});
test('only a newly generated completed CSV is eligible for download',()=>{
 const submittedAt=Date.parse('2026-12-09T11:23:00Z');
 const rows=[{name:'affiliate_orders_100.csv',downloadable:true,generatedAt:submittedAt},{name:'affiliate_orders_200.csv',downloadable:false,generatedAt:submittedAt},{name:'../secret.csv',downloadable:true,generatedAt:submittedAt},{name:'affiliate_orders_250.csv',downloadable:true,generatedAt:submittedAt-60000}];
 assert.equal(chooseFreshExport(rows,['affiliate_orders_100.csv'],submittedAt),null);rows.push({name:'affiliate_orders_300.csv',downloadable:true,generatedAt:submittedAt+1000});assert.equal(chooseFreshExport(rows,['affiliate_orders_100.csv'],submittedAt).name,'affiliate_orders_300.csv');
 assert.equal(exportCreatedAt('在2026/12/9 12:23:00生成完毕'),submittedAt);assert.equal(exportCreatedAt('在2026/7/9 13:23:00生成完毕'),Date.parse('2026-07-09T11:23:00Z'));assert.ok(Number.isNaN(exportCreatedAt('正在生成')));
});
