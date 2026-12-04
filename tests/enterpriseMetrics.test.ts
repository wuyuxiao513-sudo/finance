import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateEnterprise,rentRows,validateCompanySettings,type CompanySettings} from '../src/enterpriseMetrics.ts';
const settings:CompanySettings={rents:[{id:'r',name:'办公室',store:'公司公共费用',monthlyAmount:'1000.00',start:'2026-01-15',end:'2026-12-20'}],taxes:[{id:'t',name:'税',store:'公司公共费用',date:'2026-02-02',amount:'100.25',note:''}]};
const report={demo:true,latest_date:'2026-03-01',modules:{business:{rows:[{id:'1',order_id:'1',store:'A',date:'2026-02-05',category:'settled',gross:'1000',customer_shipping:'10',quantity:1,goods:'200',outbound:'10',platform_fee:'20',affiliate:'30',smart_promotion:'5',fbt:'6',return_shipping:'0',refund_type:''}]},income:{rows:[{id:'1',order_id:'1',store:'A',received:'900'}]},ad_cost:{rows:[]}}};
const payment=(id:string,type:string,status:string,amount:string)=>({id,type,status,cny:amount,purpose:id,updated:'2026-03-01',history:[{time:'2026-02-06'}],workflow:{store:'A'}});
test('rent charges whole intersected calendar months, including short ranges, year boundaries and lease limits',()=>{
 assert.equal(rentRows(settings.rents,'2026-02-28','2026-02-28').length,1);
 assert.equal(rentRows(settings.rents,'2026-02-28','2026-03-01').length,2);
 assert.equal(rentRows(settings.rents,'2026-02-28','2026-04-01').length,3);
 assert.equal(rentRows(settings.rents,'2025-12-01','2026-01-15').length,1);
 assert.equal(rentRows(settings.rents,'2026-12-21','2027-02-01').length,0);
 const year={...settings.rents[0],start:'2025-01-01',end:'2027-12-31'};
 assert.deepEqual(rentRows([year],'2026-12-31','2027-01-01').map(r=>r.date),['2026-12','2027-01']);
});
test('company income equals shop income and costs recognize approved reimbursements and eligible corporate expenses once',()=>{
 const payments=[payment('pending','报销','审批中','10'),payment('approved','报销','待付款','20'),payment('paid','报销','已完成','30'),payment('rejected','报销','已驳回','999'),payment('purchase','采购预付款','待付款','700'),payment('operating','其他对公付款','待付款','40'),payment('office','办公场地费用（国内）','已完成','1000'),payment('recharge','广告充值费用','已完成','888')];
 const r=calculateEnterprise(report,payments,settings,{store:'',start:'2026-02-01',end:'2026-02-28'});
 assert.equal(r.income.value,1010);assert.equal(r.costs.shop.value,271);assert.equal(r.costs.rent.value,1000);assert.equal(r.costs.tax.value,100.25);assert.equal(r.costs.reimbursement.value,50);assert.equal(r.costs.corporate.value,40);assert.equal(r.cost.value,1461.25);assert.equal(r.profit.value,-451.25);
 assert.deepEqual(r.pages.procurement.cards.map(c=>c.metric.value),[700,0,700]);
 assert.deepEqual(r.pages.reimbursement.cards.map(c=>c.metric.value),[30,20,10]);
 assert.equal(r.companyRows.filter(r=>r.id==='approved').length,1);
 const paid=calculateEnterprise(report,payments.map(p=>p.id==='approved'?{...p,status:'已完成'}:p),settings,{store:'',start:'2026-02-01',end:'2026-02-28'});
 assert.equal(paid.cost.value,r.cost.value);assert.deepEqual(paid.pages.reimbursement.cards.map(c=>c.metric.value),[50,0,10]);
});
test('approved non-purchase operating expenses include freight while deposits and rent use their own cost sources',()=>{
 const payments=[payment('freight','头程整柜物流费用','待付款','123.45'),payment('warehouse','仓储服务费用','已完成','25.50'),payment('unapproved','其他对公付款','审批中','999'),payment('rent','办公场地费用（国内）','已完成','1000'),payment('recharge','广告充值费用','已完成','888')];
 const r=calculateEnterprise(report,payments,settings,{store:'',start:'2026-02-01',end:'2026-02-28'});
 assert.equal(r.costs.corporate.value,148.95);
 assert.deepEqual(r.corporate.map(p=>p.id),['freight','warehouse']);
});
test('application date controls inclusion independently of payment updates and store/public expenses stay separate',()=>{
 const p=payment('one','采购尾款','已完成','25');const r=calculateEnterprise(report,[p],settings,{store:'A',start:'2026-02-01',end:'2026-02-28'});
 assert.equal(r.procurement.length,1);assert.equal(r.costs.rent.value,0);assert.equal(r.costs.tax.value,0);
 assert.equal(calculateEnterprise(report,[p],settings,{store:'',start:'2026-03-01',end:'2026-03-02'}).procurement.length,0);
 assert.equal(calculateEnterprise(report,[p],settings,{store:'',start:'2026-01-01',end:'2026-02-01'}).latest,'2026-02-06');
});
test('invalid manual amounts and inverted leases are rejected',()=>{
 assert.throws(()=>validateCompanySettings({...settings,rents:[{...settings.rents[0],end:'2025-12-01'}]}));
 assert.throws(()=>validateCompanySettings({...settings,taxes:[{...settings.taxes[0],amount:'NaN'}]}));
 assert.deepEqual(validateCompanySettings(settings),settings);
});
