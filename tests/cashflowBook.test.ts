import test from 'node:test';
import assert from 'node:assert/strict';
import {bankRows,calculateCashflow,emptyBook,validateBook} from '../src/cashflowBook.ts';
const accounts=[{id:'usd',name:'USD账户',currency:'USD',group:'fx_account',amount:'100',date:'2026-12-07',current:true},{id:'cny',name:'人民币',currency:'CNY',group:'bank',amount:'200',date:'2026-12-07'}];
test('historical balances require the exact closing date, including manual API fallback',()=>{
 const b=emptyBook();b.accounts=accounts;b.balances=[{id:'b',account:'usd',date:'2026-12-01',amount:'80'}];
 const r=calculateCashflow(accounts,[],b,'2026-12-01','2026-12-01');assert.equal(r.balances[0].balance,80);assert.equal(r.balances[1].balance,null);assert.equal(r.totals.find(t=>t.currency==='CNY')?.missing,1);
 assert.equal(calculateCashflow(accounts,[],b,'','').balances[0].balance,100);
});
test('pending plans filter on due dates, completion removes pending and adds actual flow without duplication',()=>{
 const e={id:'p',account:'usd',currency:'USD',date:'2026-12-10',kind:'receivable',amount:'10.01',status:'pending'};
 assert.equal(calculateCashflow(accounts,[e],emptyBook(),'2026-12-01','2026-12-07').totals.find(t=>t.currency==='USD')?.receivable,0);
 const t=calculateCashflow(accounts,[{...e,kind:'inflow',status:'completed'}],emptyBook(),'','').totals.find(t=>t.currency==='USD')!;assert.equal(t.receivable,0);assert.equal(t.inflow,10.01);
});
test('API unknown entries are excluded until classified, internal transfer legs never inflate operating cashflow',()=>{
 const live=bankRows([{id:'c',name:'Wise',environment:'production',lastSync:'2026-12-07T01:00:00Z',balances:[{currency:'USD',amount:'12'}],transactions:[{id:'1',date:'2026-12-07',currency:'USD',amount:'10',description:'in'},{id:'2',date:'2026-12-07',currency:'USD',amount:'-10',description:'out'}]},{id:'s',environment:'sandbox',balances:[{currency:'USD',amount:'999'}]}]);
 const b=emptyBook();let t=calculateCashflow(live.accounts,live.entries,b,'','').totals[0];assert.equal(t.balance,12);assert.equal(t.inflow,0);assert.equal(t.outflow,0);
 for(const r of live.entries)b.classifications[r.id]='transfer';t=calculateCashflow(live.accounts,live.entries,b,'','').totals[0];assert.equal(t.transfer,10);assert.equal(t.outflow,0);
});
test('currency filters and transfer destination preserve separate currencies; invalid entries are rejected',()=>{
 const b=emptyBook();b.accounts=accounts;b.entries=[{id:'x',account:'usd',toAccount:'cny',currency:'USD',kind:'transfer',amount:'10',toAmount:'72',description:'exchange',date:'2026-12-07'}];assert.doesNotThrow(()=>validateBook(b));
 const r=calculateCashflow(accounts,b.entries,b,'','','CNY','cny');assert.equal(r.rows.length,1);assert.equal(r.totals.length,1);assert.equal(r.totals[0].currency,'CNY');assert.equal(r.totals[0].inflow,0);
 assert.throws(()=>validateBook({...b,entries:[{...b.entries[0],toAccount:'usd'}]}));assert.throws(()=>validateBook({...b,balances:[{account:'usd',date:'2026-02-30',amount:'1'}]}));
});
