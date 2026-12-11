import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {feeSummary,validateFees,feeCSV,feePages} from '../src/shopFeeDetails.ts';
const load=(name:string)=>JSON.parse(fs.readFileSync(new URL('../public/demo/'+name+'.json',import.meta.url),'utf8'));
const rows=validateFees(load('shop-fee-details'));
const sum=(a:any[],key:string)=>a.reduce((n,r)=>n+Math.round(Number(r[key])*100),0)/100;
test('imported affiliate totals reconcile source workbook; other demo fees remain unchanged',()=>{
 const orders=load('store-0-all').modules.business.rows,fees=load('shop-fees').rows;
 for(const [page,expected] of [['affiliate',987.13],['smart_promotion',sum(fees,'smart_promotion')],['fbt',sum(fees,'fbt')]] as const){const r=feeSummary(rows,page,'','','');assert.equal(r.values[0],expected);assert.equal(sum(r.rows,'amount'),expected);if(page!=='smart_promotion')assert.equal(Math.round((r.values[1]+r.values[2])*100)/100,expected)}
 assert.equal(feeSummary(rows,'smart_promotion','','','').values[1],12);
});
test('date/store filters drive cards and detail; daily average counts calendar days and empty range is zero',()=>{
 const r=feeSummary(rows,'smart_promotion','美国示例店','2026-11-01','2026-11-30');assert.ok(r.rows.every(r=>r.store==='美国示例店'&&r.date.startsWith('2026-11')));assert.equal(r.days,30);assert.equal(r.values[2],Math.round(r.values[0]*100/30)/100);assert.equal(sum(r.rows,'amount'),r.values[0]);
 assert.deepEqual(feeSummary(rows,'fbt','','2030-01-01','2030-01-02').values,[0,0,0]);
});
test('commission filters settlement date for settled rows and order date for pending rows',()=>{
 const sample=[{id:'s',kind:'affiliate',date:'2026-11-01',settlement_date:'2026-11-05',store:'A',amount:'10.00',status:'settled'},{id:'p',kind:'affiliate',date:'2026-11-05',store:'A',amount:'2.00',status:'pending'}];
 assert.deepEqual(feeSummary(sample,'affiliate','','2026-11-05','2026-11-05').values,[12,10,2]);assert.equal(feeSummary(sample,'affiliate','','2026-11-01','2026-11-01').rows.length,0);
});

test('online affiliate records use Seller order creation dates for all statuses without dropping settled commissions',()=>{
 const sample=[{id:'s',kind:'affiliate',date_basis:'order_date',date:'2026-11-01',settlement_date:'2026-12-05',store:'',amount:'10.00',status:'settled'},{id:'p',kind:'affiliate',date_basis:'order_date',date:'2026-11-01',store:'',amount:'2.00',status:'pending'},{id:'x',kind:'affiliate',date_basis:'order_date',date:'2026-11-01',store:'',amount:'0.00',status:'ineligible'}];
 assert.deepEqual(feeSummary(sample,'affiliate','','2026-11-01','2026-11-01').values,[12,10,2]);assert.equal(feeSummary(sample,'affiliate','','2026-11-01','2026-11-01').rows.length,3);
 assert.deepEqual(feeSummary(sample,'affiliate','','2026-12-05','2026-12-05').values,[0,0,0]);
 assert.deepEqual(feeSummary(sample,'affiliate','','','').values,[12,10,2]);
});
test('workbook rows preserve long order IDs and line items, exclude ineligible estimates and use original BRL',()=>{
 const selected=rows.filter(r=>r.kind==='affiliate');assert.equal(selected.length,324);assert.equal(new Set(selected.map(r=>r.order_id)).size,264);
 assert.ok(selected.every(r=>r.currency==='BRL'&&r.store===''&&typeof r.order_id==='string'&&/^\d{18}$/.test(r.order_id)));
 assert.equal(selected.filter(r=>r.status==='ineligible').length,47);assert.ok(selected.filter(r=>r.status==='ineligible').every(r=>r.amount==='0.00'));
 assert.deepEqual(feeSummary(rows,'affiliate','','','').values,[987.13,952.41,34.72]);
 assert.ok(selected.filter(r=>r.status==='settled').every(r=>/^2026-\d{2}-\d{2}$/.test(r.settlement_date)));
});
test('invalid or duplicate records fail; exported CSV includes all filtered records and escapes formula cells',()=>{
 assert.throws(()=>validateFees({demo:true,rows:[rows[0],rows[0]]}));assert.throws(()=>validateFees({demo:true,rows:[{...rows[0],amount:'NaN'}]}));
 const selected=feeSummary(rows,'affiliate','','','').rows;const csv=feeCSV(selected,feePages.affiliate.columns);assert.ok(csv.startsWith('\uFEFF'));assert.equal(csv.split('\r\n').length,selected.length+1);assert.ok(feeCSV([{...selected[0],creator:'@formula'}],feePages.affiliate.columns).includes("'@formula"));
});
