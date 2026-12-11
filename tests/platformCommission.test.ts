import test from 'node:test';
import assert from 'node:assert/strict';
import {financialFees,platformCommissionCents} from '../src/financialFees.ts';
const row={id:'one',orderId:'123',sku:'456',date:'2026-12-01',currency:'EUR',product:'product',payoutStatus:'Paid',raw:{'TikTok Shop commission fee':'-1,25','Affiliate Commission':'-9'}};
test('platform commission uses settlement column for paid and pending; ignores unsettled and affiliate',()=>{
 const result=financialFees({reports:{settled:{lines:[row,{...row,id:'two',payoutStatus:'Pending',platformCommission:30}]},unsettled:{lines:[{...row,platformCommission:-999}]}}},'commission');
 assert.deepEqual(result.rows.map(r=>[r.basis,r.fee]),[['已打款订单',125],['待打款订单',-30]]);
 assert.equal(result.rows.reduce((n,r)=>n+r.fee!,0),95);
});
test('missing commission stays unknown; zero and positive reversals are preserved',()=>{
 assert.equal(platformCommissionCents({raw:{}}),null);
 assert.equal(platformCommissionCents({raw:{'TikTok Shop commission fee':''}}),null);
 assert.equal(platformCommissionCents({platformCommission:null,raw:row.raw}),null);
 assert.equal(platformCommissionCents({raw:{'TikTok Shop commission fee':'0'}}),0);
 assert.equal(platformCommissionCents({rawRows:[row.raw,{'TikTok Shop commission fee':'0.25'}]}),-100);
});
test('commission filtering uses inclusive order dates and preserves currencies',()=>{
 const rows=[row,{...row,date:'2026-12-02',currency:'USD'},{...row,date:'2026-12-03'}];
 const result=financialFees({reports:{settled:{lines:rows}}},'commission','2026-12-01','2026-12-02');
 assert.deepEqual(result.rows.map(r=>r.currency),['EUR','USD']);
});
