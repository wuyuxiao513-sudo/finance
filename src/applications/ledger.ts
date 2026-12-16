import type {Payment, PaymentData} from '../PaymentCenter';

export type Role = {id:string; name:string; menus:number[]; steps:number[]; companies:string[]};
export type Category = {
 id:number; p:number; name:string; alias:string; active:boolean; companies:string[]; flow:string[];
 fields:{name:string; type:string; opts:string; must:boolean}[];
};
export type Application = {rootId?:number;kind:string; company:string; path:string; flow:string[]; details:string[][]};
export const firms=['A 公司','B 公司','C 公司'];
export const fallbackRates:Record<string,number>={CNY:1,USD:7.2,BRL:1.3,EUR:7.8,GBP:9.1,MXN:.4};
export const applicationPages=['categories','create','approvals','payment_center','permissions','expense_summary'];
export const levels=['一级审批','二级审批','三级审批'];
export function defaultRoles():Role[]{
 const role=(id:string,name:string,menus:number[],steps:number[]=[],companies=firms)=>({id,name,menus,steps,companies});
 return [
  role('staff','普通员工',[1,2],[],[firms[0]]),role('lead','直属主管',[1,2],[0],[firms[0]]),
  role('head','部门负责人',[1,2,3,5],[1],[firms[0]]),role('director','总经理',[1,2,3,5],[2]),
  role('finance','财务',[2,3,5]),role('cashier','出纳',[2]),role('admin','系统管理员',[1,2,3,0,4,5],[0,1,2])
 ];
}
export function visiblePayments(data:PaymentData,role:Role){
 return data.payments.filter(p=>p.application?role.companies.includes(p.application.company):role.id==='admin');
}
export const requestTypes:Record<string,string>={'费用报销':'报销','采购申请':'采购预付款','付款申请':'其他对公付款','借款申请':'借款申请','备用金申请':'备用金申请'};
export function newApplication(data:PaymentData,body:Record<string,any>,now:string,id:string):Payment {
 const {kind,company,store,flow,details,currency,category,request_id}=body;
 if(!Object.hasOwn(requestTypes,kind)||!firms.includes(company))throw Error('申请类型或所属公司无效');
 if(!Array.isArray(flow)||flow.length!==3||new Set(flow).size!==3||flow.some(n=>!String(n).trim()))throw Error('请选择三位不同的审批人');
 if(!Array.isArray(details)||!details.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(v=>typeof v==='string')))throw Error('申请明细无效');
 const unpriced=body.amount==='';
 if(!unpriced&&!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(String(body.amount)))throw Error('请填写有效金额，最多两位小数');
 const cents=Math.round(Number(body.amount)*100);
 const rate=Number(data.rates.find(r=>r.currency===currency)?.rate??fallbackRates[currency]);
 const cny=Math.round(cents*rate);
 if(!Number.isSafeInteger(cents)||(!unpriced&&cents<=0)||!Number.isSafeInteger(cny)||rate<=0)throw Error('金额或汇率无效');
 const path=category||'未分类',applicant=body.applicant?.trim()||'本机管理员';
 const snapshot=structuredClone({kind,company,path,details,flow,rootId:body.rootId});
 return {
  id,request_id,application:snapshot,type:requestTypes[kind],department:company,applicant,project:'',
  supplier_id:null,contract_id:null,currency,amount:unpriced?'':(cents/100).toFixed(2),rate:String(rate),cny:unpriced?'':(cny/100).toFixed(2),
  due:'',purpose:body.note?.trim()||path,notes:'',stage:0,status:'审批中',node:levels[0]+' · '+flow[0],
  workflow:{store:store||'未指定店铺',expense:path,invoice_status:'',evidence:'',recipient_account:'',recipient_bank:'',limit:'',needs_executive:true},
  planned_account:null,paid_account:null,receipt:null,recognized_at:null,paid_at:null,updated:now,
  history:[{action:'提交申请',actor:applicant,time:now,note:kind+' · '+path}]
 };
}
export function advanceApplication(p:Payment,now:string,note:string){
 if(!p.application||p.status!=='审批中'||p.stage<0||p.stage>2)throw Error('该申请当前不能审批');
 const {flow}=p.application;
 p.history.push({action:levels[p.stage]+'通过',actor:flow[p.stage],time:now,note});
 p.stage++;
 if(p.stage===3&&p.amount===''){p.status='已通过';p.node='审批结束'}
 else if(p.stage===3){p.status='待付款';p.node='待财务核验';p.recognized_at=now}
 else p.node=levels[p.stage]+' · '+flow[p.stage];
 p.updated=now;
}
