import test from 'node:test';
import assert from 'node:assert/strict';
import {applyPaymentChange} from '../src/localPayments.ts';
import {defaultRoles, visiblePayments} from '../src/applications/ledger.ts';

const now='2026-12-16T12:00:00+08:00';
const base=()=>({
 payments:[],contracts:[],rates:[{currency:'USD',rate:'7.2'}],
 accounts:[{id:'a',currency:'USD',status:'正常可用',orig_balance:'100.00',reserved_balance:'0.00',available_balance:'100.00'}]
});
const draft={kind:'费用报销',company:'A 公司',category:'办公 / 文具',store:'A',amount:'20.30',currency:'USD',
 flow:['主管','总监','总经理'],details:[['内容','文具']],request_id:'once',previous:null};
const send=(body={},data:any=base())=>applyPaymentChange(data,'applications','POST',{...draft,...body},now,'one');
function act(data:any,action='approve',extra={}){
 const p=data.payments[0];
 return applyPaymentChange(data,'payments/one/action','POST',{
  action,expected_stage:p.stage,expected_status:p.status,expected_revision:p.history.length,note:'test',...extra
 },now,'unused');
}

test('three approvals before payment, duplicate requests and stale reviews do not reapply',()=>{
 let data=send();
 assert.equal(send({},data).payments.length,1);
 assert.equal(data.payments[0].cny,'146.16');
 assert.throws(()=>act(data,'pay'));
 for(let step=0;step<3;step++){
  data=act(data);
  assert.equal(data.payments[0].history[step+1].actor,draft.flow[step]);
  assert.throws(()=>act(data,'approve',{expected_stage:step}),/状态已变化/);
 }
 assert.equal(data.payments[0].status,'待付款');
 assert.equal(data.accounts[0].available_balance,'100.00');
 assert.throws(()=>act(data,'pay',{account_id:'a'}),/凭证/);
 data=act(data,'pay',{account_id:'a',receipt:'receipt'});
 assert.equal(data.accounts[0].available_balance,'79.70');
 assert.throws(()=>act(data,'pay'),/已经结束/);
});
test('blank amount requests allow review only, zero and malformed amounts are rejected',()=>{
 const d=send({amount:''});
 const done=act(act(act(d)));
 assert.equal(done.payments[0].status,'已通过');
 assert.equal(done.payments[0].recognized_at,null);
 assert.throws(()=>act(done,'pay'),/已经结束/);
 assert.throws(()=>act(d,'reject',{note:''}),/驳回原因/);
 assert.equal(act(d,'reject').payments[0].status,'已驳回');
 for(const amount of ['0','-1','1.234','NaN'])assert.throws(()=>send({amount}));
});
test('saved requests keep original path, rate and reviewers after settings change',()=>{
 const data=send({kind:'采购申请'});
 const changed=applyPaymentChange(data,'application-categories','PUT',{previous:null,categories:[{name:'新类目'}]},now,'unused');
 assert.throws(()=>send({request_id:'second'},changed),/类目已变更/);
 const updated=applyPaymentChange(changed,'rates/USD','PUT',{rate:'8'},now,'unused');
 const p=act(updated).payments[0];
 assert.equal(p.type,'采购预付款');
 assert.equal(p.rate,'7.2');
 assert.deepEqual(p.application.flow,draft.flow);
 assert.equal(p.application.path,draft.category);
});
test('company scope hides other companies and unassigned legacy data in employee preview',()=>{
 const data=send({company:'B 公司',request_id:'two'},send());
 data.payments.push({id:'legacy'});
 const roles=defaultRoles();
 assert.deepEqual(visiblePayments(data,roles[0]).map(p=>p.application?.company),['A 公司']);
 assert.equal(visiblePayments(data,roles.find(r=>r.id==='admin')!).length,3);
 assert.throws(()=>applyPaymentChange(data,'application-permissions','PUT',{previous:null,permissions:roles.slice(0,-1)},now,'unused'),/管理员/);
});
