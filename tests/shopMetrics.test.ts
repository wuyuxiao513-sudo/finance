import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {calculateShop,mergeDemoShopFees,normalizeConfig,DEFAULT_CONFIG,type Row,type CostConfig} from '../src/shopMetrics.ts';

const emptyConfig:CostConfig={shop:[],noReturn:[],returned:[]};
const filters={store:'',start:'',end:''};
function order(id:string,extra:Row={}):Row {
 return {id,order_id:id,store:'A',sku:'SKU-1',product:'Product',date:'2026-11-20',category:'settled',refund_type:'',gross:'100',customer_shipping:'10',goods:'20',outbound:'8',return_shipping:'0',platform_fee:'6',affiliate:'8',smart_promotion:'0',fbt:'0',fde:'0',quantity:1,...extra};
}
function report(orders:Row[],income:Row[]=[],ads:Row[]=[]) {
 return {demo:true,modules:{business:{rows:orders},income:{rows:income},ad_cost:{rows:ads},refund_cost:{rows:[]},commission:{rows:[{amount:999999}]},shipping:{rows:[{amount:999999}]}}};
}
const card=(r:ReturnType<typeof calculateShop>,page:string,key:string)=>r.pages[page].cards.find(c=>c.key===key)!.metric;

test('all sales and refund totals include buyer-paid shipping, and partial refunds use whole-order payment',()=>{
 const s=order('s'),u=order('u',{category:'unsettled',gross:'200',customer_shipping:'5'});
 const p=order('p',{category:'refund',refund_type:'partial_refund',gross:'300',customer_shipping:'8',refund:'25'});
 const r=order('r',{category:'refund',refund_type:'return_refund',gross:'400',customer_shipping:'10',return_shipping:'12'});
 const data=calculateShop(report([s,u,p,r],[{...s,received:'90',amount:'100'}]),filters,emptyConfig);
 assert.equal(card(data,'business','income').value,315);
 assert.equal(card(data,'income','settled_sales').value,110);
 assert.equal(card(data,'income','unsettled_sales').value,205);
 assert.equal(card(data,'refund_cost','all').value,718);
 assert.equal(card(data,'refund_cost','no_return').value,308);
 assert.equal(card(data,'refund_cost','return_refund').value,410);
 assert.equal(data.components.no_return.value,308);
 assert.equal(data.pages.refund_cost.rows[0].customer_paid.value,308);
 assert.equal(data.history.received.value,90);
 assert.equal(data.coefficient,90/110);
});

test('history ignores both period boundaries, while current orders and ads use their own dates and selected store',()=>{
 const old=order('old',{date:'2026-10-01',gross:'100',customer_shipping:'10'});
 const later=order('later',{date:'2026-11-25',gross:'200',customer_shipping:'20'});
 const u=order('u',{category:'unsettled',date:'2026-11-15',gross:'300',customer_shipping:'30'});
 const other=order('other',{store:'B',gross:'10000',customer_shipping:'0'});
 const input=report([old,later,u,other],[{...old,received:'55'},{...later,received:'165'},{...other,received:'10000'}],[
  {id:'ad1',order_id:'old',store:'A',sku:'SKU-1',date:'2026-11-15',amount:'10',category:'paid'},
  {id:'ad2',order_id:'u',store:'A',sku:'SKU-1',date:'2026-10-01',amount:'20',category:'paid'},
  {id:'ad3',store:'B',date:'2026-11-15',amount:'100',category:'paid'},
 ]);
 const data=calculateShop(input,{store:'A',start:'2026-11-10',end:'2026-11-20'},{...emptyConfig,shop:['ad']});
 assert.equal(data.history.gross.value,330);
 assert.equal(data.history.received.value,220);
 assert.equal(data.coefficient,2/3);
 assert.equal(card(data,'income','unsettled_receipts').value,220);
 assert.equal(card(data,'business','income').value,330);
 assert.equal(card(data,'business','cost').value,10);
 assert.deepEqual(data.orders.map(x=>x.id),['u']);
 assert.deepEqual(data.pages.ad_cost.rows.map(x=>x.id),['ad1']);
 const changed=calculateShop(input,{store:'A',start:'2026-11-14',end:'2026-11-16'},emptyConfig);
 assert.equal(changed.coefficient,data.coefficient);
 assert.equal(changed.history.gross.value,data.history.gross.value);
});

test('every SKU uses the selected-store aggregate historical coefficient, rather than a SKU-specific rate',()=>{
 const h1=order('h1',{sku:'one'}),h2=order('h2',{sku:'two'});
 const u1=order('u1',{sku:'one',category:'unsettled'}),u2=order('u2',{sku:'two',category:'unsettled'});
 const data=calculateShop(report([h1,h2,u1,u2],[{...h1,received:22},{...h2,received:88}]),filters,emptyConfig);
 assert.equal(data.coefficient,0.5);
 assert.deepEqual(data.pages.receipt_forecast.rows.map(x=>x.expectedReceipt.value),[55,55]);
 assert.deepEqual(data.pages.receipt_forecast.rows.map(x=>x.coefficient),[0.5,0.5]);
});

test('cost selections use original goods, outbound shipping, platform-only fees and separate affiliate without double counting',()=>{
 const s=order('s',{cost:'3',recovered:'17',logistics_net:'1',subsidy:'7'});
 const r=order('r',{category:'refund',refund_type:'return_refund',return_shipping:'12'});
 const data=calculateShop(report([s,r],[{...s,received:'90'}]),filters,{...emptyConfig,shop:['goods','outbound','platform_fee','affiliate','return_shipping']});
 // goods 40 + outbound 16 + platform 12 + affiliate 16 + returned freight 12.
 assert.equal(card(data,'business','cost').value,96);
 assert.equal(card(data,'business','profit').value,14);
 assert.equal(card(data,'commission','all').value,12);
 assert.equal(data.components.affiliate.value,16);
 assert.equal(card(data,'shipping','return_shipping').value,12);
 assert.equal(card(data,'goods','all').value,40);
 assert.equal(card(data,'goods','settled').value,20);
 assert.equal(data.stores[0].cost.value,96);
 assert.equal(data.skus[0].cost.value,96);
});

test('unsettled goods and freight exclude refund-flagged orders and do not reclassify refund orders as settled',()=>{
 const s=order('s'),u=order('u',{category:'unsettled'});
 const flagged=order('f',{category:'unsettled',refund_type:'partial_refund'});
 const refund=order('r',{category:'refund',refund_type:'refund_only'});
 const data=calculateShop(report([s,u,flagged,refund],[{...s,received:90}]),filters,emptyConfig);
 assert.equal(card(data,'goods','settled').value,20);
 assert.equal(card(data,'goods','unsettled').value,20);
 assert.equal(card(data,'shipping','settled').value,8);
 assert.equal(card(data,'shipping','unsettled').value,8);
 assert.equal(card(data,'goods','all').value,80);
 // Income, forecasts, and commission retain ALL unsettled rows, including
 // refund-flagged rows. Only goods and shipping exclude them.
 assert.equal(card(data,'income','unsettled_sales').value,220);
 assert.equal(card(data,'business','income').value,330);
 assert.equal(card(data,'income','settled_sales').value!+card(data,'income','unsettled_sales').value!,330);
 assert.equal(card(data,'commission','unsettled').value,12);
 assert.equal(card(data,'income','unsettled_receipts').value,180);
 assert.equal(data.pages.income.rows.find(x=>x.id==='f')!.calculated_receipt.value,90);
});

test('missing and invalid costs remain incomplete with a known subtotal; explicit zero is complete',()=>{
 const missing=order('m');delete missing.smart_promotion;missing.fbt=null;
 const data=calculateShop(report([missing],[{...missing,received:90}]),filters,{...emptyConfig,shop:['goods','smart_promotion','fbt']});
 assert.equal(card(data,'business','cost').value,null);
 assert.equal(card(data,'business','cost').known,20);
 assert.deepEqual(card(data,'business','cost').missing,['智能推广费用','FBT 操作费']);
 assert.equal(card(data,'business','profit').value,null);
 assert.equal(card(data,'business','profit').known,90);
 const zero=calculateShop(report([order('z')]),filters,{...emptyConfig,shop:['smart_promotion','fbt']});
 assert.equal(card(zero,'business','cost').value,0);
 for(const invalid of ['', ' ', NaN, Infinity, undefined, false]) {
  const r=calculateShop(report([order('bad',{goods:invalid})]),filters,{...emptyConfig,shop:['goods']});
  assert.equal(card(r,'business','cost').value,null);
  assert.equal(card(r,'business','cost').known,0);
 }
});

test('missing buyer shipping is not silently zero, but known merchandise contributes to provisional totals',()=>{
 const s=order('s');delete s.customer_shipping;
 const result=calculateShop(report([s],[{...s,received:90}]),filters,emptyConfig);
 assert.equal(card(result,'income','settled_sales').value,null);
 assert.equal(card(result,'income','settled_sales').known,100);
 assert.deepEqual(card(result,'income','settled_sales').missing,['买家另付运费']);
 assert.equal(result.coefficient,null);
});

test('refund loss settings are independent from refund payment cards and avoid doubling default shop cost',()=>{
 const p=order('p',{category:'refund',refund_type:'partial_refund',fde:'2',smart_promotion:'3'});
 const r=order('r',{category:'refund',refund_type:'return_refund',return_shipping:'12',fde:'4',smart_promotion:'5'});
 const a=calculateShop(report([p,r]),filters,{...emptyConfig,shop:['no_return','return_shipping'],noReturn:['goods','platform_fee','fde','smart_promotion'],returned:['return_shipping','platform_fee','fde','smart_promotion']});
 assert.equal(a.refundLoss.noReturn.value,31);
 assert.equal(a.refundLoss.returned.value,27);
 assert.equal(card(a,'business','cost').value,122);
 assert.equal(card(a,'refund_cost','all').value,220);
 const b=calculateShop(report([p,r]),filters,{...emptyConfig,shop:['no_return','return_shipping']});
 assert.equal(b.refundLoss.noReturn.value,0);
 assert.equal(card(a,'business','cost').value,card(b,'business','cost').value);
});

test('advertising uses paid_amount first, supports partial payments, and unknown states remain missing',()=>{
 const ads=[
  {id:'part',store:'A',date:'2026-11-20',amount:'100',paid_amount:'35',category:'paid'},
  {id:'paid',store:'A',date:'2026-11-20',amount:'20',category:'paid'},
  {id:'pending',store:'A',date:'2026-11-20',amount:'10',status:'待付'},
 ];
 const data=calculateShop(report([],[],ads),filters,{...emptyConfig,shop:['ad']});
 assert.equal(card(data,'ad_cost','all').value,130);
 assert.equal(card(data,'ad_cost','paid').value,55);
 assert.equal(card(data,'ad_cost','pending').value,75);
 assert.equal(card(data,'business','cost').value,130);
 assert.equal(data.pages.ad_cost.rows[0].paid.value,35);
 const unknown=calculateShop(report([],[],[{store:'A',date:'2026-11-20',amount:10}]),filters,emptyConfig);
 assert.equal(card(unknown,'ad_cost','all').value,10);
 assert.equal(card(unknown,'ad_cost','paid').value,null);
 assert.equal(card(unknown,'ad_cost','pending').value,null);
 const bad=calculateShop(report([],[],[{amount:10,paid_amount:15}]),filters,emptyConfig);
 assert.equal(card(bad,'ad_cost','paid').value,null);
});

test('missing received never falls back to gross-like amount; explicit zero and negative receipts are handled without NaN',()=>{
 const s=order('s'),u=order('u',{category:'unsettled'});
 for(const value of [undefined,null,'']) {
  const source:Row={...s,amount:100};if(value!==undefined)source.received=value;
  const result=calculateShop(report([s,u],[source]),filters,emptyConfig);
  assert.equal(result.history.received.value,null);
  assert.equal(result.coefficient,null);
  assert.equal(card(result,'income','unsettled_receipts').value,null);
 }
 const zero=calculateShop(report([s,u],[{...s,received:0}]),filters,emptyConfig);
 assert.equal(zero.coefficient,0);
 assert.equal(card(zero,'income','unsettled_receipts').value,0);
 const negative=calculateShop(report([s,u],[{...s,received:-5}]),filters,emptyConfig);
 assert.equal(negative.history.received.value,-5);
 assert.equal(negative.coefficient,null);
 assert.equal(card(negative,'income','unsettled_receipts').value,null);
});

test('no historical sales cannot produce a made-up coefficient, and zero unsettled sales forecast exactly zero',()=>{
 const noHistory=calculateShop(report([order('u',{category:'unsettled'})]),filters,emptyConfig);
 assert.equal(noHistory.coefficient,null);
 assert.equal(card(noHistory,'income','unsettled_receipts').value,null);
 const zero=order('s',{gross:0,customer_shipping:0});
 const data=calculateShop(report([zero],[{...zero,received:0}]),filters,emptyConfig);
 assert.equal(data.coefficient,null);
 assert.equal(card(data,'income','unsettled_receipts').value,0);
 const serialized=JSON.stringify(data);
 assert.ok(!serialized.includes('NaN'));assert.ok(!serialized.includes('Infinity'));
});

test('minor-unit arithmetic avoids floating point drift, configuration is validated, and source data is not mutated',()=>{
 const a=order('a',{goods:'0.10'}),b=order('b',{goods:'0.20'});
 const input=report([a,b]),before=JSON.stringify(input);
 const data=calculateShop(input,filters,{shop:['goods','goods','unknown'],noReturn:[],returned:[]} as CostConfig);
 assert.equal(card(data,'business','cost').value,0.3);
 assert.deepEqual(data.config.shop,['goods']);
 assert.equal(JSON.stringify(input),before);
 const normalized=normalizeConfig(null);normalized.shop.length=0;
 assert.ok(DEFAULT_CONFIG.shop.length>0);
 assert.deepEqual(normalizeConfig({shop:[],noReturn:['fde','fde','bogus'],returned:[]}),{shop:[],noReturn:['fde'],returned:[]});
});

test('forecast detail rounding distributes the cent remainder and always reconciles to the total',()=>{
 const s=order('s',{gross:3,customer_shipping:0});
 const a=order('a',{category:'unsettled',sku:'one',gross:1,customer_shipping:0});
 const b=order('b',{category:'unsettled',sku:'two',gross:1,customer_shipping:0});
 const result=calculateShop(report([s,a,b],[{...s,received:1}]),filters,emptyConfig);
 assert.equal(result.coefficient,1/3);
 assert.equal(card(result,'receipt_forecast','unsettled_receipts').value,0.67);
 const summed=(rows:Row[],key:string)=>rows.reduce((n,row)=>n+Math.round(row[key].value*100),0);
 assert.equal(summed(result.pages.receipt_forecast.rows,'expectedReceipt'),67);
 assert.equal(summed(result.skus,'expectedReceipt'),67);
 assert.equal(summed(result.stores,'expectedReceipt'),67);
 assert.equal(summed(result.orders.filter(x=>x.category==='unsettled'),'calculated_receipt'),67);
 assert.ok(result.pages.receipt_forecast.rows.some(x=>x.rounding_adjustment===0.01));
});

const demoPath=process.env.SHOP_DEMO_FIXTURE||new URL('../public/demo/store-0-all.json',import.meta.url);

test('supplemental demo costs cover every order and reconcile after date, store and formula filtering',()=>{
 const original=JSON.parse(readFileSync(demoPath,'utf8'));
 const fees=JSON.parse(readFileSync(new URL('../public/demo/shop-fees.json',import.meta.url),'utf8'));
 const enriched=mergeDemoShopFees(original,fees);
 assert.equal(fees.rows.length,56);
 assert.ok(enriched.modules.business.rows.every((r:Row)=>r.smart_promotion!==undefined&&r.fbt!==undefined));
 assert.ok(original.modules.business.rows.every((r:Row)=>r.smart_promotion===undefined));
 const period={store:'',start:'2026-11-03',end:'2026-11-09'};
 const data=calculateShop(enriched,period);
 assert.equal(data.components.smart_promotion.value,132);
 assert.equal(data.components.fbt.value,136.5);
 assert.equal(card(data,'business','cost').value,4230.51);
 assert.equal(card(data,'business','profit').value,-1343.51);
 assert.deepEqual(card(data,'business','cost').missing,[]);
 assert.deepEqual(data.refundLoss.noReturn.missing,['FDE 发货费']);
 const sum=(rows:Row[],key:string)=>rows.reduce((n,r)=>n+Math.round(r[key].known*100),0);
 assert.equal(sum(data.stores,'cost'),423051);
 assert.equal(sum(data.skus,'cost'),423051);
 const separate=data.stores.map(r=>calculateShop(enriched,{...period,store:r.store}));
 assert.equal(separate.reduce((n,r)=>n+Math.round(r.components.smart_promotion.known*100),0),13200);
 assert.equal(separate.reduce((n,r)=>n+Math.round(r.components.fbt.known*100),0),13650);
 const without=calculateShop(enriched,period,{...DEFAULT_CONFIG,shop:DEFAULT_CONFIG.shop.filter(k=>!['smart_promotion','fbt'].includes(k))});
 assert.equal(card(without,'business','cost').value,3962.01);
 const all=calculateShop(enriched,filters);
 assert.equal(all.components.smart_promotion.value,452.83);
 assert.equal(all.components.fbt.value,586.5);
 assert.equal(card(all,'business','cost').value,16303.16);
});

test('demo fee enrichment never leaks across stores or real reports, overwrites fees, or accepts duplicate and invalid fees',()=>{
 const a={store:'A',order_id:'same',smart_promotion:'0.00'};
 const b={store:'B',order_id:'same'};
 const raw={demo:true,modules:{business:{rows:[a,b]}}};
 const fee={store:'A',order_id:'same',smart_promotion:'2.55',fbt:'6.23'};
 const fees={demo:true,rows:[fee]};
 const result=mergeDemoShopFees(raw,fees);
 assert.equal(result.modules.business.rows[0].smart_promotion,'0.00');
 assert.equal(result.modules.business.rows[0].fbt,'6.23');
 assert.equal(result.modules.business.rows[1].fbt,undefined);
 assert.equal((a as Row).fbt,undefined);
 const live={...raw,demo:false};assert.equal(mergeDemoShopFees(live,fees),live);
 assert.throws(()=>mergeDemoShopFees(raw,{demo:true,rows:[fee,fee]}),/重复/);
 assert.throws(()=>mergeDemoShopFees(raw,{demo:true,rows:[{...fee,fbt:'NaN'}]}),/金额/);
});
test('real demo full-history and seven-day totals agree with independently inspected values',{skip:!existsSync(demoPath)},()=>{
 const path=demoPath;
 const input=JSON.parse(readFileSync(path,'utf8'));
 const all=calculateShop(input,filters);
 assert.equal(all.history.gross.value,8084);
 assert.equal(all.history.received.value,6547.24);
 assert.equal(card(all,'business','income').value,12137);
 assert.equal(card(all,'business','cost').value,null);
 assert.equal(card(all,'business','cost').known,15263.83);
 assert.equal(card(all,'business','profit').known,-3126.83);
 assert.equal(card(all,'refund_cost','all').value,6335);
 assert.equal(card(all,'refund_cost','no_return').value,4076);
 assert.equal(card(all,'refund_cost','return_refund').value,2259);
 assert.equal(card(all,'income','unsettled_receipts').value,3282.53);
 const period=calculateShop(input,{store:'',start:'2026-11-03',end:'2026-11-09'});
 assert.equal(card(period,'income','settled_sales').value,1624);
 assert.equal(card(period,'income','unsettled_sales').value,1263);
 assert.equal(card(period,'business','income').value,2887);
 assert.equal(card(period,'business','cost').known,3962.01);
 assert.equal(card(period,'business','profit').known,-1075.01);
 assert.equal(card(period,'refund_cost','all').value,2480);
 assert.equal(period.coefficient,all.coefficient);
 for(const result of [all,period]){
  const expected=Math.round(card(result,'receipt_forecast','unsettled_receipts').value!*100);
  for(const rows of [result.pages.receipt_forecast.rows,result.skus,result.stores])
   assert.equal(rows.reduce((n,row)=>n+Math.round(row.expectedReceipt.value*100),0),expected);
 }
});
