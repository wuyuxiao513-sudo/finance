import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterFinanceDateRange} from '../src/financeDateRange.ts';
const input=JSON.parse(readFileSync(new URL('../public/demo/finance-0-all.json',import.meta.url),'utf8'));
const cents=(rows:any[],field='amount')=>rows.reduce((n,r)=>n+Math.round(Number(r[field]||0)*100),0);
test('custom dates filter expense and profit cards together with their rows without mutating the source',()=>{
 const before=JSON.stringify(input),r=filterFinanceDateRange(input,'2026-11-03','2026-11-09');
 for(const key of ['enterprise','procurement','firstmile','storage','reimbursement','marketing','labor','cashflow_payables','cashflow_receivables','cashflow_ledger']){
  const mod=r.modules[key];assert.ok(mod.rows.every((row:any)=>row.date>='2026-11-03'&&row.date<='2026-11-09'));
  for(const card of mod.cards)assert.equal(Math.round(Number(card.amount)*100),cents(mod.rows.filter((row:any)=>card.key==='all'||row.category===card.key||row.group===card.key)),key);
 }
 const p=r.modules.profit;
 assert.equal(Math.round(Number(p.cards[0].amount)*100),cents(p.rows,'income'));
 assert.equal(Math.round(Number(p.cards[2].amount)*100),cents(p.rows,'profit')-cents(r.modules.enterprise.rows));
 assert.equal(JSON.stringify(input),before);assert.equal(r.period_meta,null);
});
test('cashflow custom ranges reconcile receivables, payables and trajectory while retaining balance and future plan snapshots',()=>{
 const r=filterFinanceDateRange(input,'2026-11-03','2026-11-09'),m=r.modules,c=m.cashflow;
 assert.equal(Math.round(Number(c.fund_overview.payable.total_cny)*100),cents(m.cashflow_payables.rows));
 assert.equal(Math.round(Number(c.fund_overview.receivable.total_cny)*100),cents(m.cashflow_receivables.rows));
 assert.deepEqual(c.fund_overview.balance,input.modules.cashflow.fund_overview.balance);
 assert.deepEqual(m.cashflow_plan,input.modules.cashflow_plan);
 assert.equal(cents(m.cashflow_ledger.flow_graph.links),cents(m.cashflow_ledger.rows));
 assert.equal(m.accounts.rows.length,input.modules.accounts.rows.length);
});
test('empty dates return all data and a future empty range has zero dated totals',()=>{
 assert.equal(filterFinanceDateRange(input,'',''),input);
 const r=filterFinanceDateRange(input,'2099-01-01','2099-01-02');
 for(const key of ['profit','enterprise','procurement','cashflow_payables','cashflow_receivables','cashflow_ledger']){
  assert.equal(r.modules[key].rows.length,0);assert.ok(r.modules[key].cards.every((c:any)=>Number(c.amount)===0));
 }
 assert.equal(r.modules.cashflow_ledger.flow_graph.links.length,0);
});
