import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateEnterprise} from '../src/enterpriseMetrics.ts';
import {routedRows,mergeCostRows} from '../src/applications/costRouting.ts';

const row=(rootId:number,status='待付款')=>({
 id:String(rootId),application:{rootId,path:'改名 / 子类',details:[]},type:'报销',amount:'10.00',cny:'72.00',status,
 history:[{time:'2026-12-16'}],workflow:{store:'A'}
});
const rows=[101,103,106,110,112].map(id=>row(id));
const report={demo:true,latest_date:'2026-12-16',modules:{business:{rows:[]},income:{rows:[]},ad_cost:{rows:[]}}};
function metrics(payments:any[]){
 return calculateEnterprise(report,payments,{rents:[],taxes:[]},{store:'A',start:'2026-12-16',end:'2026-12-16'});
}
test('category routing keeps reimbursement tracking while recognizing each cost only once',()=>{
 const data=metrics(rows);
 assert.equal(data.reimbursement.length,5);
 assert.equal(data.procurement.length,1);
 assert.equal(data.costs.other.value,72);
 assert.equal(data.costs.reimbursement.value,216);
 assert.equal(data.companyRows.length,4);
 assert.equal(metrics(rows.map(p=>({...p,status:'已完成'}))).cost.known,data.cost.known);
 assert.equal(metrics([row(112,'审批中'),row(112,'已驳回')]).costs.other.known,0);
 assert.equal(metrics([{...row(106),application:{path:'其他费用'}}]).costs.other.known,72);
});
test('first mile and marketing roll up only approved submissions and keep existing rows',()=>{
 for(const [page,key] of [['marketing','store_ad'],['firstmile','pending']]){
  const input={cards:[{key,amount:'10.00',count:1,hint:''}],rows:[{id:'existing'}]};
  const linked=routedRows([...rows,row(103,'审批中'),row(101,'已驳回')],page);
  const merged=mergeCostRows(input,linked);
  assert.equal(merged.cards[0].amount,'82.00');
  assert.equal(merged.rows.length,2);
  assert.equal(mergeCostRows(merged,linked).rows.length,2);
  assert.equal(input.cards[0].amount,'10.00');
 }
});
