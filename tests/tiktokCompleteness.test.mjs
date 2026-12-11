import test from 'node:test';
import assert from 'node:assert/strict';
import {collectSmartPages} from '../server/tiktok-smart.mjs';
import {syncSummary,createSyncManager} from '../server/tiktok-browser.mjs';
const raw=(page,hasNext,ids)=>({page,hasNext,start:'2026-12-01',end:'2026-12-08',currency:'EUR',roi:'0',gmv:'0,00 €',cost:'0,00 €',rate:'0%',shopLabel:'Shop',updatedText:'Updated',search:'',total:null,products:ids.map(id=>[`Item\nID: ${id}`,'Beauty','1,00 €','1','1'])});
test('smart reads every page, resetting initial page and preserving platform zero metrics',async()=>{
 const pages=[raw(1,true,['1','2']),raw(2,true,['3','4']),raw(3,false,['5'])];let index=1;const messages=[];
 const result=await collectSmartPages({read:async()=>pages[index],first:async()=>{index=0},next:async()=>{index++},progress:m=>messages.push(m)});
 assert.equal(result.products.length,5);assert.equal(result.pages,3);assert.equal(result.gmv,'0,00 €');assert.equal(messages.length,3);
});
test('smart refuses duplicate pages, wrong totals, partial paging and changed dates',async()=>{
 for(const second of [raw(2,false,['1']),{...raw(2,false,['2']),start:'2026-11-01'},raw(1,false,['2'])]){
  let index=0;const pages=[raw(1,true,['1']),second];await assert.rejects(collectSmartPages({read:async()=>pages[index],first:async()=>{},next:async()=>{index++}}));
 }
 await assert.rejects(collectSmartPages({read:async()=>({...raw(1,false,['1']),total:2}),first:async()=>{},next:async()=>{}}),/应有 2/);
 await assert.rejects(collectSmartPages({read:async()=>({...raw(1,false,['1']),search:'only-one'}),first:async()=>{},next:async()=>{}}),/搜索条件/);
});
test('sync summaries distinguish line items, unique orders, range and expected count',()=>{
 assert.deepEqual(syncSummary('affiliate',{rows:[{order_id:'1'},{order_id:'1'},{order_id:'2'}],source:{start:'2026-01-01',end:'2026-01-02',expectedRows:3}}),{count:3,orders:2,start:'2026-01-01',end:'2026-01-02',exportRange:[],expectedCount:3});
});
test('saved data verification ignores JSON key order but catches missing rows',async()=>{
 const saved={};const manager=createSyncManager({store:{update:async(k,v)=>{saved[k]=k==='affiliate'?{...v,rows:[]}:{...v,products:[{orders:1,id:'1'}]}},read:async()=>saved},smart:async()=>({products:[{id:'1',orders:1}]}),affiliate:async()=>({rows:[{order_id:'1'}]})});
 manager.start();await manager.wait();assert.equal(manager.status().results.smart.ok,true);assert.equal(manager.status().results.affiliate.ok,false);assert.equal(manager.status().status,'partial');
});
