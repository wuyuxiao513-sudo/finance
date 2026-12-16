import {submissionDate,confirmed as approved,destination} from './applications/costRouting.ts';
import {calculateShop,DEFAULT_CONFIG,type CostConfig,type Metric} from './shopMetrics.ts';
type Row=Record<string,any>;
export type Rent={id:string;name:string;store:string;monthlyAmount:string;start:string;end:string};
export type Tax={id:string;name:string;store:string;date:string;amount:string;note:string};
export type CompanySettings={rents:Rent[];taxes:Tax[]};
export const COMPANY_STORAGE_KEY='yassclean.company-costs.v1';
export const DEFAULT_COMPANY:CompanySettings={rents:[{id:'demo-office',name:'示例办公室租金',store:'公司公共费用',monthlyAmount:'8000.00',start:'2026-10-01',end:'2026-12-31'}],taxes:[]};
export function validateCompanySettings(value:any):CompanySettings{
 const date=(d:unknown)=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 const amount=(n:unknown)=>/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(String(n))&&Number.isSafeInteger(Math.round(Number(n)*100));
 if(!Array.isArray(value?.rents)||!Array.isArray(value?.taxes))throw new Error('公司费用配置格式无效');
 for(const r of value.rents)if(!r.id||!r.name?.trim()||!r.store||!amount(r.monthlyAmount)||!date(r.start)||!date(r.end)||r.start>r.end)throw new Error('请填写租约名称、归属、有效月租及起止日期');
 for(const t of value.taxes)if(!t.id||!t.name?.trim()||!t.store||!amount(t.amount)||!date(t.date))throw new Error('请填写税务名称、归属、费用日期及有效金额');
 for(const key of ['rents','taxes'])if(new Set(value[key].map((r:Row)=>r.id)).size!==value[key].length)throw new Error('费用编号重复');
 return structuredClone(value);
}
const minor=(v:any)=>Math.round(Number(v||0)*100);
const total=(rows:Row[],field='amount')=>rows.reduce((n,r)=>n+minor(r[field]),0)/100;
const m=(value:number,count=0):Metric=>({value,known:value,missing:[],count});
const add=(metrics:Metric[]):Metric=>{const missing=[...new Set(metrics.flatMap(r=>r.missing))],known=metrics.reduce((n,r)=>n+minor(r.known),0)/100;return {value:missing.length?null:known,known,missing,count:metrics.reduce((n,r)=>n+r.count,0)}};
export {submissionDate};
export function rentRows(rents:Rent[],start:string,end:string){
 const rows:Row[]=[];
 for(const rent of rents){
  const from=[start||rent.start,rent.start].sort().at(-1)!,to=[end||rent.end,rent.end].sort()[0];if(from>to)continue;
  const a=from.slice(0,7),b=to.slice(0,7);let year=Number(a.slice(0,4)),month=Number(a.slice(5,7));
  while(`${year}-${String(month).padStart(2,'0')}`<=b){const key=`${year}-${String(month).padStart(2,'0')}`;rows.push({id:`${rent.id}/${key}`,record_id:rent.id,name:rent.name,store:rent.store,date:key,category:'rent',amount:rent.monthlyAmount,source:'租金配置',status:'按自然月计整月',note:'租约与所选日期有交集即计该月整月租金'});if(++month>12){month=1;year++}}
 }
 return rows;
}
export function calculateEnterprise(report:any,payments:Row[],settings:CompanySettings,filters:{store:string;start:string;end:string},config:CostConfig=DEFAULT_CONFIG){
 payments=payments.filter(p=>!p.application||p.amount!=='');
 const shop=calculateShop(report,filters,config);
 const dates=[...(report?.modules?.business?.rows||[]).map((r:Row)=>r.date),...payments.map(submissionDate),...settings.taxes.map(r=>r.date)].filter(Boolean).sort();
 const first=filters.start||dates[0]||report.latest_date,last=filters.end||dates.at(-1)||report.latest_date;
 const matches=(r:Row)=>!filters.store||r.store===filters.store;
 const within=(date:string)=>(!filters.start||date>=filters.start)&&(!filters.end||date<=filters.end);
 const applications:Row[]=payments.map(p=>({...p,destination:destination(p),date:submissionDate(p),store:p.workflow?.store||'未归属（历史单据）',amount:String(p.cny),name:p.purpose,source:'申报单自动同步',note:p.workflow?.expense||p.type})).filter(r=>matches(r)&&within(r.date));
 const active=applications.filter(p=>['审批中','待付款','已完成'].includes(p.status));
 const isPurchase=(p:Row)=>p.destination?p.destination==='procurement':['采购预付款','采购尾款'].includes(p.type);
 const procurement:Row[]=active.filter(isPurchase).map(p=>({...p,category:p.status==='已完成'?'paid':'pending'}));
 const reimbursement:Row[]=active.filter(p=>p.type==='报销').map(p=>({...p,category:p.status==='已完成'?'paid':p.status==='待付款'?'approved':'pending'}));
 const recognizedReimbursement=reimbursement.filter(p=>approved(p)&&!isPurchase(p)&&p.destination!=='other');
 // Prepayments and office payments have their own recognition sources. Avoid
 // charging purchase cost, rent, or advertising recharge twice.
 const excludedTypes=['借款申请','备用金申请','报销','采购预付款','采购尾款','办公场地费用（国内）','广告充值费用'];
 const other=active.filter(p=>p.destination==='other').map(p=>({...p,category:'other'}));
 const recognizedOther=other.filter(approved);
 const corporate:Row[]=active.filter(p=>approved(p)&&!isPurchase(p)&&p.destination!=='other'&&p.type!=='报销'&&(p.destination||!excludedTypes.includes(p.type))).map(p=>({...p,category:'corporate'}));
 const rents=rentRows(settings.rents.filter(matches),first,last);
 const taxes=settings.taxes.filter(t=>matches(t)&&within(t.date)).map(t=>({...t,category:'tax',source:'手工录入',status:'已登记'}));
 const income=shop.pages.business.cards.find(c=>c.key==='income')!.metric,shopCost=shop.pages.business.cards.find(c=>c.key==='cost')!.metric;
 const costs={shop:shopCost,rent:m(total(rents),rents.length),tax:m(total(taxes),taxes.length),reimbursement:m(total(recognizedReimbursement),recognizedReimbursement.length),corporate:m(total(corporate),corporate.length),other:m(total(recognizedOther),recognizedOther.length)};
 const cost=add(Object.values(costs)),profit=add([income,{...cost,value:cost.value===null?null:-cost.value,known:-cost.known}]);
 const card=(key:string,label:string,metric:Metric)=>({key,label,metric});
 const groupCard=(rows:Row[],key:string,label:string)=>card(key,label,m(total(key==='all'?rows:rows.filter(r=>r.category===key)),(key==='all'?rows:rows.filter(r=>r.category===key)).length));
 const companyRows:Row[]=[...rents,...taxes,...recognizedReimbursement.map(r=>({...r,category:'reimbursement'})),...corporate,...recognizedOther];
 return {shop,income,cost,profit,costs,rents,taxes,corporate,other,basePending:active.filter(p=>p.destination==='enterprise'&&!approved(p)),procurement,reimbursement,companyRows,applications,latest:dates.at(-1)||report.latest_date,excluded:applications.filter(p=>!companyRows.some(r=>r.id===p.id)),first,last,
  pages:{
   profit:{cards:[card('income','企业收入',income),card('cost','公司成本',cost),card('profit','企业利润',profit)],rows:companyRows},
   enterprise:{cards:[card('all','公司成本',cost),card('rent','办公室房租',costs.rent),card('tax','税务成本',costs.tax),card('reimbursement','员工报销',costs.reimbursement),card('corporate','对公经营费用',costs.corporate),card('other','其他费用',costs.other)],rows:companyRows},
   procurement:{cards:[groupCard(procurement,'all','采购总额'),groupCard(procurement,'paid','已付款'),groupCard(procurement,'pending','待付款')],rows:procurement},
   reimbursement:{cards:[groupCard(reimbursement,'paid','已报销'),groupCard(reimbursement,'approved','待付款'),groupCard(reimbursement,'pending','审批中')],rows:reimbursement},
  },
 };
}
