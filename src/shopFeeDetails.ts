export type FeeRow={id:string;kind:string;date:string;store:string;amount:string;[key:string]:any};
export const feePages:Record<string,{kind:string;title:string;note:string;columns:[string,string][];labels:string[]}>= {
 affiliate:{kind:'affiliate',title:'联盟佣金',note:'按订单结算记录汇总联盟佣金',columns:[['settlement_date','结算日期'],['order_id','订单编号'],['store','店铺'],['creator','达人账号'],['amount','佣金金额'],['status','结算状态']],labels:['佣金总额','已结算佣金','待结算佣金']},
 smart_promotion:{kind:'smart_promotion',title:'智能推广费用',note:'按推广计划汇总费用',columns:[['date','日期'],['campaign','推广计划'],['store','店铺'],['method','推广方式'],['amount','推广费用']],labels:['推广总费用','推广计划数','日均费用']},
 fbt:{kind:'fbt',title:'FBT 操作费用',note:'按仓内操作记录汇总费用',columns:[['date','日期'],['operation_id','操作单号'],['store','店铺'],['type','费用类型'],['quantity','操作件数'],['amount','操作费用']],labels:['操作费用总额','出库操作费','退货处理费']},
};
const minor=(v:string)=>{if(!/^\d+\.\d{2}$/.test(v))throw Error('示例费用金额无效');const n=Number(v.replace('.',''));if(!Number.isSafeInteger(n))throw Error('费用金额超出范围');return n};
export function validateFees(data:any):FeeRow[]{if(data?.demo!==true||!Array.isArray(data.rows))throw Error('示例费用明细格式无效');const ids=new Set();for(const r of data.rows){if(!r.id||ids.has(r.id)||!Object.values(feePages).some(p=>p.kind===r.kind)||(typeof r.store!=='string'||(!r.store&&!(r.kind==='affiliate'&&data.sources?.affiliate)))||!/^\d{4}-\d{2}-\d{2}$/.test(r.date))throw Error('示例费用包含重复或无效记录');ids.add(r.id);minor(r.amount)}return data.rows}
export function feeSummary(rows:FeeRow[],page:string,store:string,start:string,end:string){
 const meta=feePages[page];const date=(r:FeeRow)=>r.kind==='affiliate'&&r.status==='settled'&&r.date_basis!=='order_date'?r.settlement_date:r.date;const selected=rows.filter(r=>r.kind===meta.kind&&(!store||r.store===store)&&(!start||date(r)>=start)&&(!end||date(r)<=end)).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
 const sum=(list:FeeRow[])=>{const n=list.reduce((n,r)=>n+minor(r.amount),0);if(!Number.isSafeInteger(n))throw Error('费用合计超出范围');return n/100};
 const total=sum(selected),dates=selected.map(r=>r.date).sort(),first=start||dates[0],last=end||dates.at(-1);const days=first&&last?Math.max(1,Math.round((Date.parse(last)-Date.parse(first))/86400000)+1):0;
 const values=page==='affiliate'?[total,sum(selected.filter(r=>r.status==='settled')),sum(selected.filter(r=>r.status==='pending'))]:page==='fbt'?[total,sum(selected.filter(r=>r.type==='outbound')),sum(selected.filter(r=>r.type==='return'))]:[total,new Set(selected.map(r=>r.campaign_id)).size,days?Math.round(total*100/days)/100:0];
 if(page!=='smart_promotion')return {rows:selected,values,days};
 const grouped=new Map<string,FeeRow>();for(const r of selected){const key=JSON.stringify([r.store,r.campaign_id,r.date]);const old=grouped.get(key);grouped.set(key,old?{...old,amount:((minor(old.amount)+minor(r.amount))/100).toFixed(2)}:{...r,id:key})}return {rows:[...grouped.values()],values,days};
}
export function feeCell(row:FeeRow,key:string){if(key==='status')return row.status==='settled'?'已结算':row.status==='ineligible'?'不符合条件':'待结算';if(key==='type')return row.type==='outbound'?'出库操作费':'退货处理费';return String(row[key]??'')}
export function feeCSV(rows:FeeRow[],columns:[string,string][]){const quote=(v:string)=>'"'+(/^[=+@\-\t\r]/.test(v)?"'"+v:v).replaceAll('"','""')+'"';return '\uFEFF'+[columns.map(([,label])=>quote(label)).join(','),...rows.map(r=>columns.map(([k])=>quote(feeCell(r,k))).join(','))].join('\r\n')}
