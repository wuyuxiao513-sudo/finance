// Older saved reports retain the original settlement column in raw/rawRows.
export function platformCommissionCents(row:any):number|null{
 if(Object.prototype.hasOwnProperty.call(row,'platformCommission'))return row.platformCommission;
 const originals=row.rawRows||[row.raw||{}];let total=0;
 for(const raw of originals){const key=Object.keys(raw).find(k=>['tiktok shop commission fee','平台佣金'].includes(k.toLowerCase().replace(/\s+/g,' ').trim()));if(!key)return null;let v=String(raw[key]??'').trim().replace(/^[A-Z]{3}\s*|\s*[A-Z]{3}$/g,'').replace(/\s/g,'');if(v.includes(','))v=v.lastIndexOf(',')>v.lastIndexOf('.')?v.replaceAll('.','').replace(',','.'):v.replaceAll(',','');if(!/^-?\d+(?:\.\d{1,4})?$/.test(v))return null;const cents=Math.round(Number(v)*100);if(!Number.isSafeInteger(cents))return null;total+=cents}return total;
}
export type FinancialRow={id:string;orderId:string;sku:string;product:string;date:string;currency:string;basis?:string;payoutStatus?:string;sellerShippingDiscount?:number|null;affiliateCommission?:number|null;affiliateAdsCommission?:number|null;customerRefund?:number|null;[key:string]:any};
export function financialFees(data:any,page:string,start='',end=''):{rows:(FinancialRow & {fee:number|null})[];pendingPayout:FinancialRow[];excludedRefunds:number}{
 const reports=data.reports||{},orders=reports.orders?.rows||[],refunded=new Set(orders.filter((r:any)=>Number(r.refund||0)!==0||/refund|return|退款|退货/i.test(r.status)).map((r:any)=>r.orderId));
 const settled=reports.settled?.lines||reports.settled?.rows||[],unsettled=reports.unsettled?.lines||reports.unsettled?.rows||[];
 for(const r of [...settled,...unsettled])if(Number(r.customerRefund||0)!==0)refunded.add(r.orderId);
 const range=(r:FinancialRow)=>(!start||r.date>=start)&&(!end||r.date<=end);
 const paid=(r:FinancialRow)=>/^(paid|completed|已付款|已打款)$/i.test(r.payoutStatus||'');
 const completedIds=new Set(settled.filter(paid).map((r:FinancialRow)=>JSON.stringify([r.orderId,r.sku])));
 if(page==='commission')return {rows:settled.filter(range).map((r:FinancialRow,i:number)=>{const original=platformCommissionCents(r);return {...r,id:(r.id||r.orderId+'-'+r.sku)+'-'+i,basis:paid(r)?'已打款订单':'待打款订单',platformCommission:original,fee:original===null?null:-original}}),pendingPayout:[],excludedRefunds:0};
 const pendingPayout=settled.filter((r:FinancialRow)=>range(r)&&!paid(r));
 const selected=[...settled.filter((r:FinancialRow)=>paid(r)).map((r:FinancialRow)=>({...r,basis:'已完成订单'})),...unsettled.filter((r:FinancialRow)=>!completedIds.has(JSON.stringify([r.orderId,r.sku]))&&(page!=='shipping'||!refunded.has(r.orderId))).map((r:FinancialRow)=>({...r,basis:'未结算订单'}))].filter(range);
 const rows=selected.map((r:FinancialRow,i:number)=>({...r,id:r.id+'-'+i,fee:page==='shipping'?r.sellerShippingDiscount==null?null:-r.sellerShippingDiscount:r.affiliateCommission==null||r.affiliateAdsCommission==null?null:-(r.affiliateCommission+r.affiliateAdsCommission)}));
 return {rows,pendingPayout,excludedRefunds:unsettled.filter((r:FinancialRow)=>range(r)&&refunded.has(r.orderId)).length};
}
