export type Row = Record<string, any>;

// Enrich only the explicitly labelled demo report. Never overwrite existing
// order fees or reuse another store's order number.
export function mergeDemoShopFees(report:any,fees:any) {
 if(report?.demo!==true||fees?.demo!==true)return report;
 if(!Array.isArray(fees.rows)||!Array.isArray(report?.modules?.business?.rows))throw new Error('示例费用数据格式无效');
 const key=(r:Row)=>JSON.stringify([r.store,r.order_id||r.id]);
 const byOrder=new Map<string,Row>();
 for(const row of fees.rows){
  if(!row||typeof row.store!=='string'||typeof row.order_id!=='string')throw new Error('示例费用缺少店铺或订单号');
  if(byOrder.has(key(row)))throw new Error('示例费用包含重复订单');
  for(const field of ['smart_promotion','fbt'])if(typeof row[field]!=='string'||!/^\d+\.\d{2}$/.test(row[field])||BigInt(row[field].replace('.',''))>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('示例费用金额格式无效');
  byOrder.set(key(row),row);
 }
 return {...report,modules:{...report.modules,business:{...report.modules.business,rows:report.modules.business.rows.map((order:Row)=>{
  const fee=byOrder.get(key(order));
  if(!fee)return order;
  const added:Row={};
  for(const field of ['smart_promotion','fbt'])if(!Object.prototype.hasOwnProperty.call(order,field))added[field]=fee[field];
  return Object.keys(added).length?{...order,...added,supplemental_fee_source:'人工演示费用，非真实账单'}:order;
 })}}};
}
export type CostConfig = {shop:string[];noReturn:string[];returned:string[]};
export type Metric = {value:number|null;known:number;missing:string[];count:number};
export type MetricCard = {key:string;label:string;metric:Metric;hint:string};
export type SummaryRow = {
 store:string;sku?:string;product?:string;orders:number;quantity:Metric;
 income:Metric;customerPaid:Metric;cost:Metric;profit:Metric;
 settledGross:Metric;settledReceived:Metric;unsettledGross:Metric;expectedReceipt:Metric;
};
export const COST_OPTIONS = {
 shop:[{key:'goods',label:'商品原始成本'},{key:'outbound',label:'发货物流成本'},{key:'platform_fee',label:'平台佣金'},{key:'ad',label:'广告消耗'},{key:'no_return',label:'仅退款 / 部分退款订单总付款'},{key:'return_shipping',label:'退货退款运费'},{key:'affiliate',label:'联盟佣金'},{key:'smart_promotion',label:'智能推广费用'},{key:'fbt',label:'FBT 操作费'}],
 noReturn:[{key:'goods',label:'商品原始成本'},{key:'platform_fee',label:'平台佣金'},{key:'fde',label:'FDE 发货费'},{key:'smart_promotion',label:'智能推广费用'}],
 returned:[{key:'return_shipping',label:'退货运费'},{key:'platform_fee',label:'平台佣金'},{key:'fde',label:'FDE 发货费'},{key:'smart_promotion',label:'智能推广费用'}],
};
export const DEFAULT_CONFIG:CostConfig = {
 shop:COST_OPTIONS.shop.map(x=>x.key),
 noReturn:COST_OPTIONS.noReturn.map(x=>x.key),
 returned:COST_OPTIONS.returned.map(x=>x.key),
};
export function normalizeConfig(input:unknown):CostConfig {
 const raw=input&&typeof input==='object'?input as Partial<CostConfig>:{};
 return Object.fromEntries((['shop','noReturn','returned'] as const).map(group=>[
  group,Array.isArray(raw[group])?[...new Set(raw[group].filter(key=>COST_OPTIONS[group].some(x=>x.key===key)))]:[...DEFAULT_CONFIG[group]],
 ])) as CostConfig;
}
const LABELS:Record<string,string>={gross:'商品销售额',customer_shipping:'买家另付运费',received:'商家实际回款',goods:'商品原始成本',outbound:'发货物流成本',platform_fee:'平台佣金',affiliate:'联盟佣金',smart_promotion:'智能推广费用',fbt:'FBT 操作费',fde:'FDE 发货费',return_shipping:'退货运费',quantity:'商品数量',amount:'广告消耗',paid_amount:'广告已付金额'};

// Sum minor units, rather than accumulating binary floating point amounts.
function cents(value:unknown):number|null {
 if((typeof value!=='string'&&typeof value!=='number')||typeof value==='number'&&!Number.isFinite(value))return null;
 const text=String(value).trim();
 if(!/^[+-]?\d+(?:\.\d+)?$/.test(text))return null;
 const negative=text.startsWith('-'),unsigned=text.replace(/^[+-]/,'');
 const [whole,fraction='']=unsigned.split('.');
 const minor=BigInt(whole)*100n+BigInt((fraction+'00').slice(0,2))+(Number(fraction[2]||'0')>=5?1n:0n);
 if(minor>BigInt(Number.MAX_SAFE_INTEGER))return null;
 return Number(minor)*(negative?-1:1);
}
function metric(minor:number,missing:string[]=[],count=0):Metric {
 const safe=Number.isSafeInteger(minor),m=[...new Set(safe?missing:[...missing,'金额超出安全计算范围'])];
 const known=safe?minor/100:0;
 return {value:m.length?null:known,known,missing:m,count};
}
function add(items:Metric[],count=items.reduce((n,m)=>n+m.count,0)):Metric {
 return metric(items.reduce((n,m)=>n+(cents(m.known)??0),0),items.flatMap(m=>m.missing),count);
}
function subtract(a:Metric,b:Metric,count=a.count):Metric {
 return metric((cents(a.known)??0)-(cents(b.known)??0),[...a.missing,...b.missing],count);
}
function field(rows:Row[],key:string):Metric {
 let total=0;const missing:string[]=[];
 for(const row of rows){const n=cents(row[key]);if(n===null)missing.push(LABELS[key]||key);else total+=n;}
 return metric(total,missing,rows.length);
}
function paid(rows:Row[]):Metric {return add([field(rows,'gross'),field(rows,'customer_shipping')],rows.length);}
function predicted(sales:Metric,coefficient:number|null):Metric {
 if(sales.value===0)return metric(0,[],sales.count);
 if(coefficient===null||!Number.isFinite(coefficient))return metric(0,[...sales.missing,'历史回款系数'],sales.count);
 const result=Math.round((cents(sales.known)??0)*coefficient);
 return metric(result,sales.missing,sales.count);
}
// Allocate cent rounding with the largest-remainder method. All detail rows use
// the same coefficient; their displayed sum must match aggregate payment × rate.
function allocatePredictions<T>(items:T[],sales:(item:T)=>Metric,set:(item:T,result:Metric,adjustment:number)=>void,total:Metric,coefficient:number|null) {
 if(coefficient===null||total.value===null||items.some(item=>sales(item).value===null))return;
 const parts=items.map((item,index)=>{const raw=(cents(sales(item).value)??0)*coefficient;return {item,index,raw,minor:Math.floor(raw),remainder:raw-Math.floor(raw)};});
 let remaining=(cents(total.value)??0)-parts.reduce((sum,p)=>sum+p.minor,0);
 const sorted=[...parts].sort((a,b)=>remaining<0?a.remainder-b.remainder||a.index-b.index:b.remainder-a.remainder||a.index-b.index);
 for(let i=0;remaining!==0&&sorted.length;i=(i+1)%sorted.length){const step=remaining>0?1:-1;sorted[i].minor+=step;remaining-=step;}
 for(const p of parts)set(p.item,metric(p.minor,[],sales(p.item).count),(p.minor-Math.round(p.raw))/100);
}
function withAmount(row:Row,m:Metric):Row {return {...row,amount:m.value,known_amount:m.known,missing:m.missing};}
const rowsOf=(report:any,key:string):Row[]=>Array.isArray(report?.modules?.[key]?.rows)?report.modules[key].rows:[];
const isRefund=(r:Row)=>typeof r.refund_type==='string'&&r.refund_type.trim()!==''&&r.refund_type!=='none';
const noReturn=(r:Row)=>['refund_only','partial_refund'].includes(r.refund_type);
const returned=(r:Row)=>r.refund_type==='return_refund';
const settled=(r:Row)=>r.category==='settled';
const unsettled=(r:Row)=>r.category==='unsettled';
const eligibleUnsettled=(r:Row)=>unsettled(r)&&!isRefund(r);
const orderKey=(r:Row)=>`${String(r.store||'')}\u0000${String(r.order_id||r.id||'')}`;
const skuKey=(r:Row)=>`${String(r.store||'')}\u0000${String(r.sku||'未分配 SKU')}`;

// amount in the demo income rows is SALES, not receipts. Never use it as
// fallback unless the upstream explicitly marks the record as a receipt.
function received(order:Row,incomeMap:Map<string,Row>):Metric {
 const source=incomeMap.get(orderKey(order));
 if(source&&Object.prototype.hasOwnProperty.call(source,'received'))return field([source],'received');
 if(Object.prototype.hasOwnProperty.call(order,'received'))return field([order],'received');
 if(source&&(source.amount_type==='received'||source.category==='settled_receipts'))return field([{received:source.amount}],'received');
 return metric(0,['商家实际回款'],1);
}
function receipts(orders:Row[],incomeMap:Map<string,Row>):Metric {return add(orders.map(r=>received(r,incomeMap)),orders.length);}

function adMetrics(rows:Row[],sourceAvailable=true) {
 const total=sourceAvailable?field(rows,'amount'):metric(0,['广告消耗数据'],0);
 const paidParts:Metric[]=[],pendingParts:Metric[]=[];
 for(const row of rows){
  const amount=field([row],'amount');
  if(Object.prototype.hasOwnProperty.call(row,'paid_amount')){
   const paidValue=field([row],'paid_amount');
   if(paidValue.value===null||paidValue.known<0||amount.value!==null&&paidValue.known>amount.known){
    paidParts.push(metric(0,['广告已付金额'],1));pendingParts.push(metric(0,['广告付款分配'],1));
   }else{
    paidParts.push(paidValue);
    pendingParts.push(amount.value===null?metric(0,amount.missing,1):subtract(amount,paidValue));
   }
  }else if(row.category==='paid'||['已付','已支付','已付款'].includes(row.status)){
   paidParts.push(amount);pendingParts.push(metric(0,[],1));
  }else if(row.category==='pending'||['待付','待支付','未付款','未付'].includes(row.status)){
   paidParts.push(metric(0,[],1));pendingParts.push(amount);
  }else{
   paidParts.push(metric(0,['广告付款状态'],1));pendingParts.push(metric(0,['广告付款状态'],1));
  }
 }
 return {all:total,paid:sourceAvailable?add(paidParts,rows.length):metric(0,['广告消耗数据'],0),pending:sourceAvailable?add(pendingParts,rows.length):metric(0,['广告消耗数据'],0)};
}

function costComponents(orders:Row[],ads:Row[],adAvailable:boolean):Record<string,Metric> {
 return {
  goods:field(orders,'goods'),outbound:field(orders,'outbound'),platform_fee:field(orders,'platform_fee'),
  ad:adMetrics(ads,adAvailable).all,no_return:paid(orders.filter(noReturn)),
  return_shipping:field(orders.filter(returned),'return_shipping'),affiliate:field(orders,'affiliate'),
  smart_promotion:field(orders,'smart_promotion'),fbt:field(orders,'fbt'),
 };
}
function selectCost(parts:Record<string,Metric>,keys:string[],count:number):Metric {return add(keys.map(k=>parts[k]||metric(0,[k])),count);}
function loss(rows:Row[],keys:string[]):Metric {return add(keys.map(k=>field(rows,k)),rows.length);}
function classifiedIncome(rows:Row[]):Metric {return paid(rows.filter(r=>settled(r)||unsettled(r)));}
const card=(key:string,label:string,m:Metric,hint:string):MetricCard=>({key,label,metric:m,hint});

export function calculateShop(report:any,filters:{store:string;start:string;end:string},input:CostConfig=DEFAULT_CONFIG) {
 const config=normalizeConfig(input);
 const allOrders=rowsOf(report,'business');
 const allIncome=rowsOf(report,'income');
 const incomeMap=new Map(allIncome.map(r=>[orderKey(r),r]));
 const refundMap=new Map(rowsOf(report,'refund_cost').map(r=>[orderKey(r),r]));
 const allAds=rowsOf(report,'ad_cost');
 const adAvailable=Array.isArray(report?.modules?.ad_cost?.rows);
 const storeMatches=(r:Row)=>!filters.store||filters.store==='全部店铺'||r.store===filters.store;
 const periodMatches=(r:Row)=>{
  const date=typeof r.date==='string'?r.date.slice(0,10):'';
  return (!filters.start||date>=filters.start)&&(!filters.end||date!==''&&date<=filters.end);
 };
 const orders=allOrders.filter(r=>storeMatches(r)&&periodMatches(r));
 const ads=allAds.filter(r=>storeMatches(r)&&periodMatches(r));
 // History intentionally ignores both visible date boundaries. It is only as
 // complete as the supplied all-history dataset, never presumed registration-to-date.
 const historicalOrders=allOrders.filter(r=>storeMatches(r)&&settled(r));
 const historicalGross=paid(historicalOrders),historicalReceived=receipts(historicalOrders,incomeMap);
 const coefficient=historicalGross.value!==null&&historicalGross.value>0&&historicalReceived.value!==null&&historicalReceived.value>=0
  ?historicalReceived.value/historicalGross.value:null;
 const history={gross:historicalGross,received:historicalReceived,count:historicalOrders.length,source:report?.demo?'当前提供的全部历史已结算示例数据（不是店铺注册以来的完整历史）':'当前提供的全部历史已结算数据；完整性取决于数据源'};
 const settledOrders=orders.filter(settled),unsettledOrders=orders.filter(unsettled),costUnsettledOrders=orders.filter(eligibleUnsettled);
 const parts=costComponents(orders,ads,adAvailable);
 const income=classifiedIncome(orders),cost=selectCost(parts,config.shop,orders.length),profit=subtract(income,cost,orders.length);
 const refundOrders=orders.filter(isRefund),noReturnOrders=orders.filter(noReturn),returnOrders=orders.filter(returned);
 const refundLoss={noReturn:loss(noReturnOrders,config.noReturn),returned:loss(returnOrders,config.returned)};
 const grossSettled=paid(settledOrders),receiptsSettled=receipts(settledOrders,incomeMap),grossUnsettled=paid(unsettledOrders),expected=predicted(grossUnsettled,coefficient);

 function summarize(groupOrders:Row[],groupAds:Row[],store:string,sku?:string,product?:string):SummaryRow {
  const p=costComponents(groupOrders,groupAds,adAvailable),inc=classifiedIncome(groupOrders),c=selectCost(p,config.shop,groupOrders.length);
  const u=paid(groupOrders.filter(unsettled));
  return {store,...(sku!==undefined?{sku,product}:{}),orders:groupOrders.length,quantity:field(groupOrders,'quantity'),income:inc,customerPaid:paid(groupOrders),cost:c,profit:subtract(inc,c),settledGross:paid(groupOrders.filter(settled)),settledReceived:receipts(groupOrders.filter(settled),incomeMap),unsettledGross:u,expectedReceipt:predicted(u,coefficient)};
 }
 const stores=[...new Set([...orders,...ads].map(r=>String(r.store||'未归属店铺')))].map(name=>summarize(orders.filter(r=>String(r.store||'未归属店铺')===name),ads.filter(r=>String(r.store||'未归属店铺')===name),name));
 const skuGroups=new Map<string,Row>();
 for(const r of [...orders,...ads])if(!skuGroups.has(skuKey(r)))skuGroups.set(skuKey(r),r);
 const skus=[...skuGroups].map(([key,r])=>summarize(orders.filter(o=>skuKey(o)===key),ads.filter(a=>skuKey(a)===key),String(r.store||'未归属店铺'),String(r.sku||'未分配 SKU'),String(r.product||'')));
 allocatePredictions(stores,r=>r.unsettledGross,(r,m)=>{r.expectedReceipt=m;},expected,coefficient);
 allocatePredictions(skus,r=>r.unsettledGross,(r,m)=>{r.expectedReceipt=m;},expected,coefficient);

 const orderRows=orders.map(row=>{
  const matchingAds=ads.filter(a=>orderKey(a)===orderKey(row));
  const orderCost=selectCost(costComponents([row],matchingAds,adAvailable),config.shop,1);
  const orderIncome=classifiedIncome([row]);
  const rec=settled(row)?received(row,incomeMap):unsettled(row)?predicted(paid([row]),coefficient):metric(0,[],1);
  return {...row,customer_paid:paid([row]),calculated_cost:orderCost,calculated_profit:subtract(orderIncome,orderCost),calculated_receipt:rec};
 });
 allocatePredictions(orderRows.filter(unsettled),r=>r.customer_paid,(r,m)=>{r.calculated_receipt=m;},expected,coefficient);
 const forecastKeys=new Map<string,Row>();
 for(const r of [...historicalOrders,...unsettledOrders])if(!forecastKeys.has(skuKey(r)))forecastKeys.set(skuKey(r),r);
 const forecastRows=[...forecastKeys].map(([key,row])=>{
  const current=unsettledOrders.filter(r=>skuKey(r)===key),past=historicalOrders.filter(r=>skuKey(r)===key);
  const summary=summarize(current,[],String(row.store||''),String(row.sku||'未分配 SKU'),String(row.product||''));
  return withAmount({...summary,historicalGross:paid(past),historicalReceived:receipts(past,incomeMap),coefficient},summary.expectedReceipt);
 });
 allocatePredictions(forecastRows,r=>r.unsettledGross,(r,m,adjustment)=>{r.expectedReceipt=m;r.amount=m.value;r.known_amount=m.known;r.missing=m.missing;r.rounding_adjustment=adjustment;},expected,coefficient);
 const adsSummary=adMetrics(ads,adAvailable);
 const pages:Record<string,{cards:MetricCard[];rows:Row[]}>= {
  business:{cards:[card('income','店铺收入',income,'已结算 + 未结算订单总付款；总付款含买家另付运费'),card('cost','店铺成本',cost,'按勾选项汇总；原商品成本与发货物流均不扣补贴或回收'),card('profit','店铺利润',profit,'店铺收入 − 已勾选店铺成本；缺项时为暂计')],rows:orderRows.map(r=>withAmount(r,r.calculated_profit))},
  income:{cards:[card('settled_sales','已结算订单 · 订单销售额',grossSettled,'用户付款总额：商品销售额 + 买家另付运费'),card('settled_receipts','已结算订单 · 回款收入',receiptsSettled,'直接使用商家回款记录，不以销售额代替'),card('unsettled_sales','未结算订单 · 订单销售额',grossUnsettled,'用户付款总额包含买家另付运费'),card('unsettled_receipts','未结算订单 · 预计回款收入',expected,'期间未结算总付款 × 全部历史已结算回款系数')],rows:orderRows.filter(r=>settled(r)||unsettled(r)).map(r=>withAmount(r,r.calculated_receipt))},
  receipt_forecast:{cards:[card('settled_sales','历史已结算销售额',historicalGross,'含买家另付运费；全部已提供历史，不随日期筛选变化'),card('settled_receipts','历史已结算回款',historicalReceived,'以已结算订单商家实际回款记录为准'),card('unsettled_sales','期间未结算销售额',grossUnsettled,'用户付款总额：商品销售额 + 买家另付运费'),card('unsettled_receipts','期间预计回款',expected,'所有 SKU 使用同一所选店铺汇总历史系数；分位尾差按最大余数法分配')],rows:forecastRows},
  goods:{cards:[card('settled','已结算商品成本',field(settledOrders,'goods'),'商品原始成本，不扣回收价值'),card('unsettled','未结算商品成本',field(costUnsettledOrders,'goods'),'未结算且没有退款标记的订单'),card('all','所有订单商品成本',parts.goods,'包含退款订单；结算状态未知的退款不强行归入已结算')],rows:orderRows.map(r=>withAmount(r,field([r],'goods')))},
  shipping:{cards:[card('settled','已结算发货物流',field(settledOrders,'outbound'),'按订单发货物流成本统计'),card('unsettled','未结算发货物流',field(costUnsettledOrders,'outbound'),'按未结算且未退款订单的发货物流成本统计'),card('return_shipping','退货退款运费',parts.return_shipping,'独立于发货物流，不重复计入')],rows:orderRows.map(r=>withAmount(r,field([r],'outbound')))},
  commission:{cards:[card('settled','已结算平台佣金',field(settledOrders,'platform_fee'),'仅平台费，不包含联盟佣金'),card('unsettled','未结算平台佣金',field(unsettledOrders,'platform_fee'),'仅平台费，不包含联盟佣金'),card('all','所有订单平台佣金',parts.platform_fee,'联盟佣金在店铺成本中单独勾选')],rows:orderRows.map(r=>withAmount(r,field([r],'platform_fee')))},
  ad_cost:{cards:[card('all','广告消耗',adsSummary.all,'全部广告消耗 = 已付 + 待付；按广告日期筛选'),card('paid','已付广告费用',adsSummary.paid,'优先使用已付金额，支持部分付款'),card('pending','待付广告费用',adsSummary.pending,'广告消耗减已付；未知付款状态显示缺项')],rows:ads.map(r=>{const m=adMetrics([r]);return withAmount({...r,paid:m.paid,pending:m.pending},m.all);})},
  refund_cost:{cards:[card('all','退款成本总额',paid(refundOrders),'按所有退款订单用户付款总额展示，包含买家另付运费；损失成本另计'),card('no_return','仅退款 · 部分退款',paid(noReturnOrders),'取订单全部付款（含买家运费），不取部分退款扣款额；损失成本另计'),card('return_refund','退货退款',paid(returnOrders),'展示订单总付款（含买家运费）；损失成本按下方配置另计')],rows:refundOrders.map(row=>{const meta=refundMap.get(orderKey(row));return withAmount({...row,...(meta?{stage_key:meta.stage_key,stage_label:meta.stage_label,stage_step:meta.stage_step,stage_pct:meta.stage_pct,steps:meta.steps}:{}),customer_paid:paid([row]),loss:loss([row],returned(row)?config.returned:config.noReturn)},paid([row]));})},
 };
 const missing=[...new Set([...Object.values(pages).flatMap(p=>p.cards.flatMap(c=>c.metric.missing)),...refundLoss.noReturn.missing,...refundLoss.returned.missing])];
 return {pages,stores,skus,coefficient,history,components:parts,refundLoss,missing,orders:orderRows,config};
}
