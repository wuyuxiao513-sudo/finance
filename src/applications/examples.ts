import type {PaymentData} from '../PaymentCenter';
import {advanceApplication,newApplication} from './ledger.ts';

// Historical demo receipts are opening records, not new debits to the account.
export function withExamples(data:PaymentData):PaymentData{
 if(data.production)return data;
 const items=[
  ['办公用品','打印纸与墨盒','356.80',3],
  ['差旅交通','客户拜访高铁票','628.00',1],
  ['办公用品','会议用品','184.50',4],
  ['差旅交通','仓库往返交通费','96.00',4],
  ['办公用品','电脑配件','419.00',2],
  ['差旅交通','展会住宿','860.00',3],
  ['办公用品','重复申报的文具','58.00',-1],
 ] as const;
 const payments=[...data.payments];
 items.forEach(([category,title,amount,step],i)=>{
  const id='DEMO-EXP-202612-'+(i+1);
  if(payments.some(p=>p.id===id))return;
  const time=(h:number)=>'2026-12-'+(15-i).toString().padStart(2,'0')+'T'+h+':00:00+08:00';
  const p=newApplication(data,{kind:'费用报销',company:i%2?'B 公司':'A 公司',store:data.stores[i%2]||'公司公摊',
   category:'公司基础费用 / '+category,flow:['林主管','周总监','李总'],currency:'CNY',amount,
   applicant:['陈琳','李明','王晓'][i%3]+'（示例）',request_id:id,note:'示例 · '+title,
   details:[['费用说明',title],['数据来源','演示单据']]},time(10),id);
  for(let j=0;j<Math.min(step,3);j++)advanceApplication(p,time(11+j),'示例审批');
  if(step===4){
   p.status='已完成';p.node='付款已登记';p.paid_at=p.updated=time(14);p.receipt='DEMO-R-'+i;
   p.history.push({action:'付款登记',actor:'示例出纳',time:p.updated,note:'历史示例回单'});
  }
  if(step===-1){
   p.status=p.node='已驳回';p.updated=time(11);
   p.history.push({action:'驳回',actor:'林主管',time:p.updated,note:'重复报销'});
  }
  payments.push(p);
 });
 return {...data,payments,permissions:data.permissions?.map(r=>r.menus.includes(3)&&!r.menus.includes(5)&&!data.expenseSummaryReady?{...r,menus:[...r.menus,5]}:r),expenseSummaryReady:true};
}
