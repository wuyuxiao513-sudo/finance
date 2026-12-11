import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseCSV,importAffiliateCSV,normalizeSmartSnapshot,reportStore,tiktokPlugin} from '../server/tiktok-reports.mjs';
const headers=['订单 ID','SKU ID','货币单位','订单状态','达人用户名','创建时间','佣金结算时间','实际佣金','实际店铺广告佣金付款','预计标准佣金付款','预计店铺广告佣金付款'];
const row=(state='已结算',overrides={})=>({...Object.fromEntries(headers.map(h=>[h,''])), '订单 ID':'577008126676147175','SKU ID':'1729974270816590128','货币单位':'EUR','订单状态':state,'达人用户名':'@creator','创建时间':'09/12/2026 10:18:12','佣金结算时间':state==='已结算'?'10/12/2026 02:00:00':'','实际佣金':state==='已结算'?'1.65':'','实际店铺广告佣金付款':state==='已结算'?'0.15':'','预计标准佣金付款':'2.10','预计店铺广告佣金付款':'0.20',...overrides});
const csv=rows=>'\uFEFF'+[headers.join(','),...rows.map(r=>headers.map(h=>'"'+String(r[h]).replaceAll('"','""')+'"').join(','))].join('\r\n');
test('CSV preserves quoted comma/newline and long IDs; commissions use correct status and currency',()=>{
 const result=importAffiliateCSV(csv([row('已结算',{'达人用户名':'name,\n"quoted"'}),row('待确认'),row('不符合条件')]));
 assert.deepEqual(result.rows.map(r=>r.amount),['1.80','2.30','0.00']);assert.equal(result.rows[0].order_id,'577008126676147175');assert.equal(result.rows[0].creator,'name,\n"quoted"');assert.equal(result.rows[0].date,'2026-12-09');assert.equal(result.rows[0].settlement_date,'2026-12-10');assert.ok(result.rows.every(r=>r.store===''&&r.currency==='EUR'));
 assert.equal(new Set(result.rows.map(r=>r.id)).size,3);
});
test('invalid/mixed reports are rejected instead of overwriting with wrong totals',()=>{
 for(const changes of [{'货币单位':'bad'},{'订单状态':'新状态'},{'创建时间':'31/02/2026'},{'实际佣金':'1,2'},{'实际佣金':'','实际店铺广告佣金付款':''},{'佣金结算时间':''}])assert.throws(()=>importAffiliateCSV(csv([row('已结算',changes)])));
 assert.throws(()=>importAffiliateCSV(csv([row(),row('待确认',{'货币单位':'BRL'})])));assert.throws(()=>parseCSV('a,"b'));assert.throws(()=>importAffiliateCSV('a,b\n1,2'));
});
const smart={url:'https://seller-es.tiktok.com/promotion/program-center/smart-program/register',currency:'EUR',start:'2026-12-01',end:'2026-12-08',capturedAt:'2026-12-09T10:50:10Z',roi:'0',gmv:'0,00 €',cost:'0,00 €',rate:'0%',products:[['Brush\nID:\n1729910121106348336','Beauty','553,80 €','17','17'],['Mirror\nID:\n1730011320242575664','Beauty','1,90 €','1','1']]};
test('smart report preserves zero headline metrics independently of product GMV',()=>{
 const r=normalizeSmartSnapshot(smart);assert.deepEqual([r.roi,r.gmv,r.cost,r.rate],[0,0,0,0]);assert.equal(r.products.reduce((n,p)=>n+Math.round(p.gmv*100),0),55570);assert.equal(r.products[0].id,'1729910121106348336');assert.equal(normalizeSmartSnapshot({...smart,gmv:'1.234,56 €'}).gmv,1234.56);assert.throws(()=>normalizeSmartSnapshot({...smart,rate:'--'}));assert.throws(()=>normalizeSmartSnapshot({...smart,products:[smart.products[0],smart.products[0]]}));
});
test('concurrent saves retain both reports and re-import replaces instead of double counting',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'finance-tiktok-'));try{const store=reportStore(directory);const report=importAffiliateCSV(csv([row()]));await Promise.all([store.update('affiliate',report),store.update('smart',normalizeSmartSnapshot(smart))]);await store.update('affiliate',report);const saved=await store.read();assert.equal(saved.affiliate.rows.length,1);assert.equal(saved.smart.cost,0)}finally{await rm(directory,{recursive:true,force:true})}
});
test('report routes reject cross-origin and remote requests before accessing data',async()=>{
 const plugin=tiktokPlugin();plugin.configResolved({root:tmpdir()});let handle;plugin.configureServer({middlewares:{use(fn){handle=fn}}});
 for(const headers of [{host:'127.0.0.1:5174'},{host:'evil.test:5174','x-tiktok-request':'1'},{host:'127.0.0.1:5174','x-tiktok-request':'1',origin:'https://evil.test'}]){let status;const res={setHeader(){},end(){status=this.statusCode}};await handle({url:'/api/tiktok/reports',method:'GET',headers,socket:{remoteAddress:'127.0.0.1',localPort:5174}},res,()=>assert.fail('route skipped'));assert.equal(status,403)}
});
