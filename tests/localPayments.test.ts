import test from 'node:test';
import assert from 'node:assert/strict';
import {applyPaymentChange} from '../src/localPayments.ts';
const base=()=>({types:['报销','采购预付款','其他对公付款'],stores:['A'],expenses:['办公杂费'],invoice_statuses:['有发票','暂缺发票'],reimbursement_limit:'500.00',payments:[] as any[],suppliers:[{id:1,name:'供应商',account:'fixture',bank:'fixture'}],contracts:[{id:1,supplier_id:1,number:'C1',amount:'1000.00',currency:'CNY',paid_amount:'0.00',committed_amount:'0.00',remaining_amount:'1000.00'}],rates:[{currency:'CNY',rate:'1'}],accounts:[{id:'a',currency:'CNY',status:'正常可用',orig_balance:'1000.00',reserved_balance:'0.00',available_balance:'1000.00'}]});
const body={type:'报销',applicant:'测试申请人',department:'财务',store:'A',purpose:'测试办公杂费',expense:'办公杂费',invoice_status:'有发票',evidence:'test-invoice',recipient_account:'test-account',currency:'CNY',amount:'100.00',due:'2026-12-03',request_id:'once'};
const now='2026-12-03T10:00:00+08:00';
function action(data:any,kind:string,extra:any={}){const p=data.payments[0];return applyPaymentChange(data,`payments/${p.id}/action`,'POST',{action:kind,expected_stage:p.stage,expected_status:p.status,expected_revision:p.history.length,account_id:'a',note:'test',receipt:'test-receipt',...extra},now,'unused')}
test('submission, approval and payment persist as one record, with account reservation and balances updated once',()=>{
 const original=base();let data=applyPaymentChange(original,'payments','POST',body,now,'local-1');assert.equal(original.payments.length,0);assert.equal(data.payments[0].status,'审批中');
 data=applyPaymentChange(data,'payments','POST',body,now,'local-2');assert.equal(data.payments.length,1);
 data=action(data,'approve');assert.equal(data.payments[0].stage,1);
 data=action(data,'approve');assert.equal(data.payments[0].status,'待付款');assert.equal(data.payments[0].stage,3);assert.equal(data.accounts[0].reserved_balance,'100.00');assert.equal(data.accounts[0].available_balance,'900.00');
 data=action(data,'pay');assert.equal(data.payments[0].status,'已完成');assert.equal(data.accounts[0].reserved_balance,'0.00');assert.equal(data.accounts[0].orig_balance,'900.00');assert.equal(data.accounts[0].available_balance,'900.00');
 assert.throws(()=>action(data,'pay'),/已经结束/);
});
test('corporate purchase follows executive review and reconciles contract paid, committed and remaining values',()=>{
 let data=applyPaymentChange(base(),'payments','POST',{...body,type:'采购预付款',supplier_id:1,contract_id:1},now,'purchase');
 assert.equal(data.contracts[0].remaining_amount,'900.00');data=action(data,'approve');data=action(data,'approve');assert.equal(data.payments[0].stage,2);assert.equal(data.accounts[0].reserved_balance,'0.00');
 data=action(data,'approve');data=action(data,'pay');assert.equal(data.contracts[0].paid_amount,'100.00');assert.equal(data.contracts[0].committed_amount,'0.00');assert.equal(data.contracts[0].remaining_amount,'900.00');
});
test('reject releases reservation and stale state, missing receipt, insufficient funds and over-limit claims are refused',()=>{
 let data=applyPaymentChange(base(),'payments','POST',body,now,'claim');
 assert.throws(()=>action(data,'approve',{expected_revision:99}),/状态已变化/);
 data=action(action(data,'approve'),'approve');
 assert.throws(()=>action(data,'pay',{receipt:''}),/凭证/);
 const rejected=action(data,'reject');assert.equal(rejected.accounts[0].reserved_balance,'0.00');assert.equal(rejected.accounts[0].available_balance,'1000.00');
 const poor=base();poor.accounts[0].orig_balance='1.00';poor.accounts[0].available_balance='1.00';const claim=action(applyPaymentChange(poor,'payments','POST',body,now,'poor'),'approve');assert.throws(()=>action(claim,'approve'),/余额不足/);
 assert.throws(()=>applyPaymentChange(base(),'payments','POST',{...body,type:'采购预付款',amount:'1001.00',supplier_id:1,contract_id:1},now,'huge'),/合同剩余/);
});
