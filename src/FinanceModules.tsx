import CostRequests from './applications/CostRequests';
import {routedRows,mergeCostRows} from './applications/costRouting';
import RecordDetailsButton from './RecordDetails';
import ExpenseImport,{useExpenseRows,expenseModule} from './ExpenseImport';
import DateRangeFilter from './DateRangeFilter';
import {filterFinanceDateRange} from './financeDateRange';
import {loadDemoReport} from './demoData';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Wallet,Package,ChartNoAxesCombined,Search,ChevronRight,ArrowLeft,X,RefreshCw,CalendarDays} from 'lucide-react';
import './commerce.css';
import './modules.css';
import RefundCostMatrix,{ALL_REFUNDS,REFUND_LABELS,REFUND_STAGES,matchesRefundType,type RefundFilter,type RefundStage} from './RefundCostMatrix';
import ReceiptForecast,{type ReceiptForecastModule} from './ReceiptForecast';
import {CashflowTrajectoryCard,AccountMatrixSection,CashflowRunwaySection,TraceStepsPanel,fmtOrig,CURRENCY_NAMES,type FlowGraph,type AccountRow,type RunwayPoint,type AccountAlert,type TraceStep} from './CashflowSection';

type Row=Record<string,any>;
type MomInfo={prev_amount?:string|number;change_pct?:string|null;trend_dir?:'up'|'down'|'flat'};
type PlanTransfer={orig_currency:string;orig_amount:string;target_currency:string;target_amount:string;count:number};
type Card={key:string;label:string;amount:string;count:number;hint:string;currency_breakdown?:{currency:string;orig:string;count:number}[];transfer_breakdown?:PlanTransfer[];uncovered?:{currency:string;amount:string}[];unassigned_count?:number}&MomInfo;
type FundSummary={label:string;total_cny:string;items:{currency:string;orig:string;cny:string}[]};
type StorePerf={
  store:string;
  orders:number;
  quantity:number;
  income:string;
  cost:string;
  refund_cost?:string;
  profit:string;
  margin:string|null;
  enterprise_cost:string;
  enterprise_profit:string;
  profit_mom?:MomInfo;
  income_mom?:MomInfo;
  refund_cost_mom?:MomInfo;
};
type RefundSub={
  key:'refund_only'|'return_refund'|'partial_refund'|'no_return';
  label:string;
  count:number;
  amount:string;
  goods_amount:string;
  cost_amount:string;
  retained_income:string;
  recovered_amount:string;
  hint:string;
  refund_mom?:MomInfo;
  cost_mom?:MomInfo;
};
type ShippingReturnSub={
  key:'return_refund'|'partial_refund';
  label:string;
  count:number;
  amount:string;
  hint:string;
}&MomInfo;
type Module={
  cards:Card[];
  rows:Row[];
  refund_breakdown?:RefundSub[];
  return_shipping_breakdown?:ShippingReturnSub[];
  enterprise_cost?:string;
  trend?:Row[];
  stores_perf?:StorePerf[];
  sku?:Row[];
  refund?:string;
  refund_cost?:string;
  unsettled?:number;
  loss_orders?:number;
  insights_mom?:Record<'refund'|'refund_cost'|'enterprise_cost'|'unsettled'|'loss_orders',MomInfo>;
  accounts_list?:AccountRow[];
  flow_graph?:FlowGraph;
  runway?:RunwayPoint[];
  account_alerts?:AccountAlert[];
  inflow_total?:string;
  outflow_total?:string;
  fund_overview?:Record<'balance'|'receivable'|'payable',FundSummary>;
};
type PeriodMeta={
  period:string;
  days:number;
  current_start:string;
  current_end:string;
  previous_start:string;
  previous_end:string;
}|null;
type Report={
  demo:boolean;
  stores:string[];
  latest_date?:string;
  period_meta?:PeriodMeta;
  modules:Record<string,Module>&{receipt_forecast?:ReceiptForecastModule};
};

const definitions:Record<string,{title:string;description:string;note:string;columns:[string,string][]}>={
 business:{title:'店铺总览',description:'从订单收入与成本，到店铺经营利润。',note:'店铺成本包含商品、平台与物流净成本；含未结算订单的预估利润。环比数据按等长上一周期自动核算。',columns:[['order_id','订单号'],['store','店铺'],['product','商品'],['date','日期'],['income','订单净收入'],['profit','订单利润'],['status','状态']]},
 income:{title:'订单收入',description:'按订单日期和结算状态查看销售额与回款。',note:'订单销售额按商品原始金额统计。本页演示回款按订单净收入扣除平台费、达人佣金和物流净额计算。',columns:[['order_id','订单号'],['store','店铺'],['product','商品'],['date','订单日期'],['gross','订单销售额'],['received','回款收入'],['expected_receipt','预计回款收入'],['status','状态']]},
 receipt_forecast:{title:'预计回款收入',description:'按 SKU 对照历史销售额与回款，用结算系数估算未结算订单的回款。',note:'',columns:[]},
 goods:{title:'商品成本',description:'按已结算与未结算订单拆分成本，查看每一件商品的投入。',note:'展示已结算与未结算订单的商品成本明细；商品单价已包含采购、包装与头程分摊（退款相关成本请前往“退款成本”模块查看）。',columns:[['order_id','订单号'],['store','店铺'],['sku','SKU'],['product','商品'],['quantity','数量'],['goods','原商品成本'],['recovered','回收成本'],['amount','净成本'],['status','状态']]},
 shipping:{title:'物流费用',description:'拆分为已完成订单与未结算订单两个部分，分类核对物流费用。',note:'退货退款物流费用计入订单物流成本；商家运费补贴按关联订单逐笔核对。订单正常发货运费在利润明细中列出。',columns:[['id','费用流水'],['order_id','关联订单'],['store','店铺'],['category_label','费用类型'],['tracking','运单号'],['carrier','承运商'],['amount','金额'],['status','状态']]},
 commission:{title:'平台佣金',description:'拆分为已结算订单佣金与未结算订单佣金两个部分，逐笔核对平台技术服务费与达人带货佣金。',note:'平台佣金 = 平台技术服务费（6%）+ 达人带货佣金（8%）；全额退款订单免收或全额冲回佣金，部分退款订单按保留净收入计提。',columns:[['id','流水号'],['order_id','关联订单'],['store','店铺'],['product','商品'],['date','订单日期'],['category_label','佣金类型'],['income','计费净收入'],['rate_label','费率'],['amount','佣金金额'],['status','状态']]},
 ad_cost:{title:'广告成本',description:'按商品短视频投流与达人直播加热拆分店铺广告花费，追踪投放产出比。',note:'此处按店铺与推广计划归集订单推广期的广告投放消耗成本；企业利润下的店铺广告费用与其他广告费用汇总请前往“广告成本”模块查看。',columns:[['id','费用单号'],['store','店铺'],['date','投放日期'],['category_label','广告类型'],['campaign','推广计划'],['account','广告账户'],['roas','ROAS'],['owner','投手'],['amount','广告花费'],['status','状态']]},
 refund_cost:{title:'退款成本',description:'按退款类型和四个退款阶段交叉查看成本，点击矩阵筛选对应明细。',note:'核算口径：仅退款 / 部分退款成本 = 扣除商家的付费金额；退货退款成本 = 扣除商家的付费金额 + 运费。时间线拆分：已发起（待审核）→ 已拒绝（售后驳回）→ 退款中（打款/退货在途）→ 已完成（结算核销）。',columns:[['id','退款单号'],['order_id','关联订单'],['store','店铺'],['product','商品'],['date','订单日期'],['category_label','退款状态区分'],['stage_label','时间线进度条'],['merchant_deduct','扣除商家付费金额'],['return_fee','运费'],['amount','退款成本'],['status','当前状态']]},
 profit:{title:'企业利润',description:'从企业收入、公司成本到企业利润，逐项核对收入与支出，并联动公司成本、采购成本、报销成本、头程整柜物流费用、仓储成本、广告成本与人力成本。',note:'企业收入 = 退款后商品净收入；公司成本 = 店铺成本 + 企业经营费用；企业利润 = 企业收入 − 公司成本（订单利润 = 退款后商品收入 − 商品净成本 − 平台费 − 达人佣金 − 发货运费 − 退款运费 + 运费补贴 + 客户自付；未结算订单为预估值）。',columns:[['order_id','订单号'],['store','店铺'],['income','订单净收入'],['cost','商品净成本'],['platform_fee','平台费'],['affiliate','达人佣金'],['outbound','发货运费'],['return_shipping','退款运费'],['subsidy','运费补贴'],['customer_shipping','客户自付'],['profit','订单利润'],['status','状态']]},
 enterprise:{title:'公司成本',description:'核对办公室房租、税务成本、员工报销和对公经营费用。',note:'员工报销与对公经营费用在审批通过时确认。采购货款、待分摊头程运费及广告预充值按原有核算口径处理。',columns:[['id','单据号'],['store','店铺'],['date','费用日期'],['category_label','费用类型'],['purpose','用途'],['source','来源'],['amount','金额'],['status','状态']]},
 procurement:{title:'采购成本',description:'按采购批次记录数量、单价与付款进度。',note:'采购台账用于查看采购支出；商品售出时成本进入订单，不把整批采购款再次扣减利润。',columns:[['id','采购单号'],['store','店铺'],['supplier','供应商'],['sku','SKU'],['quantity','采购数量'],['unit_cost','采购单价'],['amount','采购金额'],['status','付款状态']]},
 firstmile:{title:'头程整柜物流费用',description:'按整柜记录运输费用，跟踪分摊状态。',note:'当前为演示整柜费用台账；“已分摊”是示例状态，不会再次自动分摊或扣减订单成本。',columns:[['id','费用单号'],['date','计费日期'],['container','柜号'],['store','店铺'],['route','运输路线'],['carrier','物流商'],['quantity','件数'],['amount','整柜费用'],['status','分摊状态']]},
 storage:{title:'仓储成本',description:'核算海外仓与国内中转仓的周期仓租、拆柜上架及退件换标操作费。',note:'按海外仓与店铺归集周期仓租与出入库操作费（拆柜入库、贴标换标、退货质检），点击上方卡片可切换核对。',columns:[['id','费用单号'],['store','店铺'],['date','计费日期'],['warehouse','仓库名称'],['category_label','费用类型'],['volume','计费体积 / 件数'],['unit_price','计费标准'],['amount','仓储费用'],['status','核对状态']]},
 reimbursement:{title:'报销成本',description:'查看员工报销事项，按处理状态跟进。',note:'报销单审批通过后确认成本，出纳登记回单后更新为已报销。审批中的申请可在资金计划中查看。',columns:[['id','报销单号'],['store','店铺'],['date','费用日期'],['applicant','申请人'],['department','部门'],['purpose','报销事由'],['amount','报销金额'],['status','状态']]},
 marketing:{title:'广告成本',description:'拆分为店铺广告费用与其他广告费用两个部分，分类核算各项广告投入。',note:'按费用归属拆分为店铺广告费用（各店铺商品卡、短视频投流与直播间加热）与其他广告费用（品牌推广、达人公关、站外引流与素材制作），点击上方卡片可切换查看对应明细。',columns:[['id','流水号'],['store','店铺'],['date','费用日期'],['category_label','费用类别'],['account','广告账户'],['channel','投放渠道'],['owner','负责人'],['amount','金额'],['status','状态']]},
 labor:{title:'人力成本',description:'按团队核算固定薪资、绩效提成与社保福利等人工投入。',note:'已确认的团队固定薪资与绩效社保统一汇入公司成本，用于核算企业真实经营利润。',columns:[['id','核算单号'],['store','店铺'],['date','核算日期'],['category_label','费用类别'],['team','所属团队'],['headcount','人数'],['owner','负责人'],['amount','金额'],['status','状态']]},
 cashflow:{title:'企业现金流',description:'查看各币种账户余额、待收和待付款，以及未来 14 天的资金计划与账户预警。',note:'',columns:[]},
 accounts:{title:'账户与银行卡',description:'集中查看国内银行公户、企业支付宝/微信钱包、跨境外币收款户（美金 / 雷亚尔 / 英镑 / 欧元）与外币电子钱包余额。',note:'账面余额在登记回单后扣减。可用余额为原币账面余额扣除已审批待付占用。',columns:[['name','账户名称'],['account_no','账号 / 商户号'],['group_label','账户类型'],['currency','币种'],['orig_balance','原币账面余额'],['available_balance','原币可用余额'],['reserved_balance','原币待付占用'],['amount','折合人民币'],['period_in','期间流入'],['period_out','期间流出'],['status','状态']]},
 cashflow_ledger:{title:'资金流转轨迹',description:'逐笔追踪店铺回款、跨境结汇、支付宝备付金充值与对外付款的来龙去脉。',note:'点击上方轨迹图节点可快速筛选特定银行卡或支付宝钱包的进出明细；点击表格任意行可查看四步资金溯源链与电子回单号。',columns:[['id','流水号'],['date','流转日期'],['store','关联店铺'],['category_label','流转性质'],['from_account','转出源头'],['to_account','转入去向'],['channel','资金通道'],['ref_doc','关联业务单'],['amount','折合人民币'],['status','状态']]},
 cashflow_plan:{title:'资金计划与预警',description:'查看未来 14 天预计回款、到期及逾期待付，以及各账户的原币资金缺口。',note:'按账户和币种核对缺口。同日预计回款在当天付款之后计入。优先用有余量的同币种账户补足，换汇金额按记录汇率估算。',columns:[['id','计划编号'],['due_date','预计日期'],['category_label','计划类型'],['account','涉及账户'],['counterparty','对手方 / 事项'],['purpose','资金用途说明'],['priority','优先级'],['orig_amount','原币金额'],['amount','折合人民币'],['status','状态']]},
 cashflow_payables:{title:'企业待付款',description:'集中追踪采购尾款、头程海运柜费、海外仓租、日常报销与薪资房租等尚未支付的应付账单。',note:'按应付账期与款项类别分类跟进（采购与物流待付、报销与运营待付），明确拟付银行卡或电子钱包，防范逾期违约。',columns:[['id','待付单号'],['due_date','应付日期'],['store','关联店铺'],['category_label','待付类别'],['payee','收款方 / 供应商'],['purpose','款项说明'],['pay_account','拟付账户'],['orig_label','原币金额'],['amount','折合人民币'],['status','状态']]},
 cashflow_receivables:{title:'企业待收款',description:'全景汇总 TikTok 各站点平台待结算回款、跨境支付在途提现、出口退税及供应商赔付等尚未到账的应收资金。',note:'按预计回款周期与款项性质分类核对（平台待结算回款、提现在途与退税应收），联动目标收款户，辅助测算未来可用现金流。',columns:[['id','待收单号'],['expected_date','预计到账日'],['store','关联店铺'],['category_label','待收类别'],['payer','付款方 / 平台'],['purpose','款项说明'],['receive_account','目标收款户'],['orig_label','原币金额'],['amount','折合人民币'],['status','状态']]},
};

const currencyKeys=new Set(['gross','received','expected_receipt','amount','goods','recovered','income','cost','platform_fee','affiliate','outbound','return_shipping','subsidy','customer_shipping','profit','unit_cost','logistics_net','period_in','period_out','merchant_deduct','return_fee','refund_cost']);
const labels:Record<string,string>={...Object.fromEntries(Object.values(definitions).flatMap(d=>d.columns)),refund:'退款金额',refund_cost:'退款成本',merchant_deduct:'扣除商家付费金额',return_fee:'运费',cost_formula:'核算口径',refund_type_label:'退款类型',note:'核算备注',category:'分类编码',logistics_net:'物流净成本',bank_name:'开户机构',fx_rate:'折算汇率',orig_currency:'原币种',orig_amount:'原币金额',orig_label:'原币金额',due_date:'应付到期日',expected_date:'预计到账日',payee:'收款方 / 供应商',payer:'付款方 / 平台',pay_account:'拟付账户',receive_account:'目标收款户',priority:'优先级 / 账期',ref_doc:'关联业务单',receipt_no:'电子回单号',purpose:'用途说明',owner:'负责人'};
const fmt=(v:unknown)=>new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY'}).format(Number(v||0));
const fmtPlanAmount=(value:unknown,currency?:string)=>
 currency&&value!==undefined&&value!==null&&value!==''?`${currency} ${fmtOrig(value,currency)}`:'—';

function PlanCardAmounts({card}:{card:Card}){
 if(card.key==='reserve_transfer'){
  const pairs=card.transfer_breakdown??[];
  return <span className="plan-card-amounts plan-transfer-amounts">
   {pairs.map(pair=><span key={pair.orig_currency+'-'+pair.target_currency} className="plan-transfer-row">
    <span className="plan-transfer-currencies">{pair.orig_currency} → {pair.target_currency}</span>
    <strong className="plan-transfer-values">
     <span>{fmtOrig(pair.orig_amount,pair.orig_currency)}</span>
     <span className="plan-transfer-destination">
      <span>→</span>
      <span>{fmtOrig(pair.target_amount,pair.target_currency)}</span>
     </span>
    </strong>
   </span>)}
   {card.uncovered?.map(item=><span key={item.currency} className="plan-transfer-row">
    <span className="plan-transfer-currencies">{item.currency} 缺口 · 待安排资金来源</span>
    <strong className="plan-transfer-values">{fmtOrig(item.amount,item.currency)}</strong>
   </span>)}
   {!!card.unassigned_count&&<span className="plan-card-caption">{card.unassigned_count} 笔付款需核对出款账户或币种</span>}
   {!card.count&&!card.unassigned_count&&<span className="plan-transfer-values">暂无预计资金缺口</span>}
  </span>;
 }
 const items=card.currency_breakdown??[];
 const missing=card.count-items.reduce((total,item)=>total+item.count,0);
 return <span className="plan-card-amounts">
  {items.map(item=><span key={item.currency} className="plan-currency-row">
   <span>{item.currency}</span>
   <strong>{fmtOrig(item.orig,item.currency)}</strong>
  </span>)}
  {missing>0&&<span className="plan-card-caption">{missing} 条记录缺少原币金额</span>}
  {!card.count&&<span className="plan-card-caption">暂无计划</span>}
  {(missing>0||items.some(item=>item.currency!=='CNY'))&&<span className="plan-card-caption">折合人民币 {fmt(card.amount)}</span>}
 </span>;
}
const fmtPct=(v:string)=>Number(Math.abs(Number(v)).toFixed(2))+' %';

function mergeMom(a?:MomInfo,b?:MomInfo,curVal=0):MomInfo|undefined{
 if(!a&&!b)return undefined;
 const prev=Number(a?.prev_amount||0)+Number(b?.prev_amount||0);
 const diff=curVal-prev;
 const trend_dir:'up'|'down'|'flat'=diff>0?'up':diff<0?'down':'flat';
 const change_pct=prev===0?(curVal===0?'0.00':null):((diff/Math.abs(prev))*100).toFixed(2);
 return {prev_amount:prev.toFixed(2),change_pct,trend_dir};
}

function toTwoPartGoodsRefund(rbs?:RefundSub[]):RefundSub[]|undefined{
 if(!rbs?.length)return undefined;
 if(rbs.length===2)return rbs;
 const noRet=rbs.filter(x=>x.key==='refund_only'||x.key==='partial_refund');
 const ret=rbs.find(x=>x.key==='return_refund');
 const sumF=(k:'amount'|'goods_amount'|'cost_amount'|'retained_income'|'recovered_amount')=>
  noRet.reduce((acc,x)=>acc+Number(x[k]||0),0).toFixed(2);
 const costSum=Number(sumF('cost_amount'));
 const refSum=Number(sumF('amount'));
 const mergedNoRet:RefundSub={
  key:'no_return',
  label:'仅退款 / 部分退款',
  count:noRet.reduce((acc,x)=>acc+x.count,0),
  amount:sumF('amount'),
  goods_amount:sumF('goods_amount'),
  cost_amount:sumF('cost_amount'),
  retained_income:sumF('retained_income'),
  recovered_amount:sumF('recovered_amount'),
  hint:'商品未退回（含仅退款与部分退款），无库存回收冲抵，全额承担原商品成本',
  cost_mom:mergeMom(noRet[0]?.cost_mom,noRet[1]?.cost_mom,costSum),
  refund_mom:mergeMom(noRet[0]?.refund_mom,noRet[1]?.refund_mom,refSum),
 };
 return ret?[mergedNoRet,ret]:[mergedNoRet];
}

const REFUND_STAGE_MAP:Record<string,RefundStage>={
 'DEMO-TT-0017':'initiated',
 'DEMO-TT-0005':'rejected',
 'DEMO-TT-0008':'processing',
 'DEMO-TT-0014':'completed',
 'DEMO-TT-0011':'initiated',
 'DEMO-TT-0002':'processing',
 'DEMO-OCT-0038':'initiated',
 'DEMO-OCT-0034':'processing',
 'DEMO-OCT-0030':'rejected',
 'DEMO-OCT-0026':'rejected',
 'DEMO-OCT-0022':'completed',
 'DEMO-OCT-0018':'completed',
 'DEMO-OCT-0014':'processing',
 'DEMO-OCT-0010':'completed',
 'DEMO-OCT-0006':'completed',
 'DEMO-OCT-0002':'completed',
};

function enrichRefundCostMod(mod:Module):Module{
 const rows:Row[]=(mod.rows||[]).map((r):Row=>{
  const oid=String(r.order_id||String(r.id).replace('-RC',''));
  const sp=REFUND_STAGES.find(stage=>stage.key===r.stage_key)
   ??REFUND_STAGES.find(stage=>stage.key===REFUND_STAGE_MAP[oid])
   ??REFUND_STAGES[3];
  const stgKey=sp.key;
  const isRet=r.category==='return_refund'||r.refund_type==='return_refund';
  return {
   ...r,
   stage_key:stgKey,
   stage_label:sp.label,
   stage_step:sp.step,
   stage_pct:sp.pct,
   status:`${sp.label} · ${r.refund_type_label||r.category_label}`,
   steps:r.steps||[
    {step:'01 · 已发起',title:`买家发起${r.refund_type_label||'售后'}申请`,detail:`${r.date} · 订单 ${oid} 提交售后单，申请扣减 ¥${r.merchant_deduct}`,state:'done'},
    {step:'02 · 已拒绝',title:stgKey==='rejected'?'商家审核驳回售后':'商家与平台售后审核通过',detail:stgKey==='rejected'?'已提交妥投及签收凭证驳回申请':(isRet?'已核发退货地址并生成退货面单':'已确认无需退回实物，进入退款核算'),state:sp.step>=2?'done':'pending'},
    {step:'03 · 退款中',title:isRet?'退货物流在途与仓库质检':'平台通道原路退回处理中',detail:stgKey!=='rejected'?(isRet?`退货物流费 ¥${r.return_fee}，包裹运输与入库核验`:'平台结算中心冻结并执行原路退款'):'售后已于上一节点驳回关闭',state:sp.step>=3?'done':'pending'},
    {step:'04 · 已完成',title:'退款结算扣回与成本入账',detail:stgKey==='completed'?`合计退款成本 ¥${r.amount} 已完成账单核销`:'待前置流程完成后最终核销入账',state:sp.step>=4?'done':'pending'},
   ],
  };
 });
 return {...mod,rows};
}

function MomTriangle({dir}:{dir:'up'|'down'}){
 return (
  <svg className="mom-tri" width="10" height="8" viewBox="0 0 10 8" fill="currentColor" aria-hidden="true">
   {dir==='up'
    ?<path d="M4.25 1.1a.9.9 0 0 1 1.5 0l3.6 5.5A.85.85 0 0 1 8.6 8H1.4a.85.85 0 0 1-.75-1.4l3.6-5.5Z"/>
    :<path d="M4.25 6.9a.9.9 0 0 0 1.5 0l3.6-5.5A.85.85 0 0 0 8.6 0H1.4a.85.85 0 0 0-.75 1.4l3.6 5.5Z"/>}
  </svg>
 );
}

function MomBadge({mom,showPrev=false,isMoney=true,hasPeriod=true}:{mom?:MomInfo;showPrev?:boolean;isMoney?:boolean;hasPeriod?:boolean}){
 if(!hasPeriod)return <div className="mom-row"><span className="mom-badge flat">选择周期后显示环比</span></div>;
 if(!mom)return null;
 const dir=mom.trend_dir||'flat';
 if(mom.change_pct===null||mom.change_pct===undefined){
  return <div className="mom-row"><span className="mom-badge flat">— 上期基数为 {isMoney?'¥0.00':'0'}</span></div>;
 }
 return (
  <div className="mom-row">
   <span className={'mom-badge '+dir} title={mom.prev_amount!==undefined?`上一周期：${isMoney?fmt(mom.prev_amount):mom.prev_amount+' 笔'}`:undefined}>
    {dir==='up'&&<MomTriangle dir="up"/>}
    {dir==='down'&&<MomTriangle dir="down"/>}
    {dir==='flat'&&<span aria-hidden="true">—</span>}
    <span>{fmtPct(mom.change_pct)}</span>
   </span>
   {showPrev&&mom.prev_amount!==undefined&&(
    <span className="mom-prev">环比上期 {isMoney?fmt(mom.prev_amount):mom.prev_amount+' 笔'}</span>
   )}
  </div>
 );
}

type SectionSpec={id:string;category:string;refundTypes?:string[];title:string;totalLabel:string;totalField:string;costLabel?:string;costField?:string;extraLabel?:string;extraField?:string;columns:[string,string][]};

const incomeSections:SectionSpec[]=[
 {
  id:'settled',
  category:'settled',
  title:'已结算订单明细',
  totalLabel:'订单销售额合计',
  totalField:'gross',
  extraLabel:'回款收入合计',
  extraField:'received',
  columns:[['order_id','订单号'],['store','店铺'],['sku','SKU'],['product','商品'],['quantity','数量'],['date','订单日期'],['gross','订单销售额'],['platform_fee','平台费'],['affiliate','达人佣金'],['received','回款收入'],['profit','订单利润'],['status','状态']],
 },
 {
  id:'unsettled',
  category:'unsettled',
  title:'未结算订单明细',
  totalLabel:'订单销售额合计',
  totalField:'gross',
  extraLabel:'预计回款收入合计',
  extraField:'expected_receipt',
  columns:[['order_id','订单号'],['store','店铺'],['sku','SKU'],['product','商品'],['quantity','数量'],['date','订单日期'],['gross','订单销售额'],['platform_fee','预估平台费'],['affiliate','预估佣金'],['expected_receipt','预计回款收入'],['profit','预估利润'],['status','状态']],
 },
];

const goodsSections:SectionSpec[]=[
 {
  id:'goods_settled',
  category:'settled',
  title:'已结算 · 商品成本明细',
  totalLabel:'商品净成本合计',
  totalField:'cost',
  extraLabel:'对应已结算收入',
  extraField:'income',
  columns:[['order_id','订单号'],['store','店铺'],['sku','SKU'],['product','商品'],['quantity','数量'],['date','订单日期'],['goods','原商品成本'],['recovered','回收成本'],['cost','商品净成本'],['income','已结算收入'],['status','状态']],
 },
 {
  id:'goods_unsettled',
  category:'unsettled',
  title:'未结算 · 商品成本明细',
  totalLabel:'商品净成本合计',
  totalField:'cost',
  extraLabel:'对应未结算收入',
  extraField:'income',
  columns:[['order_id','订单号'],['store','店铺'],['sku','SKU'],['product','商品'],['quantity','数量'],['date','订单日期'],['goods','原商品成本'],['recovered','回收成本'],['cost','商品净成本'],['income','未结算收入'],['status','状态']],
 },
];

function IncomeSectionCard({
 title,
 totalLabel,
 totalAmount,
 costLabel,
 costAmount,
 extraLabel,
 extraAmount,
 columns,
 items,
 resetKey,
 onSelect,
 isLast,
}:{
 title:string;
 totalLabel:string;
 totalAmount:number;
 costLabel?:string;
 costAmount?:number;
 extraLabel?:string;
 extraAmount?:number;
 columns:[string,string][];
 items:Row[];
 resetKey:string;
 onSelect:(r:Row)=>void;
 isLast?:boolean;
}){
 const [q,setQ]=useState('');
 const [pg,setPg]=useState(1);
 useEffect(()=>{setPg(1)},[resetKey,q]);
 const filtered=items.filter(r=>Object.values(r).join(' ').toLowerCase().includes(q.toLowerCase()));
 const pageCount=Math.max(1,Math.ceil(filtered.length/10));
 return (
  <section className={'card income-section-card'+(isLast?' income-section-last':'')}>
   <div className="table-toolbar">
    <div className="income-section-title">
     <span className="table-label">{title} <b>{filtered.length}</b></span>
     <span className="income-section-sum">{totalLabel}：<strong>{fmt(totalAmount)}</strong></span>
     {costLabel&&costAmount!==undefined&&(
      <span className="income-section-sum cost">{costLabel}：<strong>{fmt(costAmount)}</strong></span>
     )}
     {extraLabel&&extraAmount!==undefined&&(
      <span className="income-section-sum extra">{extraLabel}：<strong>{fmt(extraAmount)}</strong></span>
     )}
    </div>
    <div className="search">
     <Search size={17}/>
     <input aria-label={`搜索${title}`} placeholder={`搜索${title}单号、SKU、商品、店铺…`} value={q} onChange={e=>setQ(e.target.value)}/>
    </div>
   </div>
   <div className="table-scroll">
    <table>
     <thead>
      <tr>{columns.map(([k,l])=><th key={k}>{l}</th>)}<th/><th>详情</th></tr>
     </thead>
     <tbody>
      {filtered.slice((pg-1)*10,pg*10).map(r=>(
       <tr key={r.id} tabIndex={0} onClick={()=>onSelect(r)} onKeyDown={e=>{if(e.key==='Enter')onSelect(r)}}>
        {columns.map(([k])=>{
         const isMoneyCol=currencyKeys.has(k)||k==='refund';
         return (
          <td key={k} className={isMoneyCol?'nowrap '+(Number(r[k])<0||(k==='refund'&&Number(r[k])>0)?'negative':''):''}>
           {k==='status'?(
            <span className={'badge '+(String(r[k]).includes('待')||String(r[k]).includes('未')?'amber':String(r[k]).includes('退款')?'gray':'green')}>{r[k]}</span>
           ):k==='refund_type_label'?(
            r[k]==='退货退款'?<span className="badge blue">退货退款</span>:r[k]==='部分退款'?<span className="badge amber">部分退款</span>:r[k]==='仅退款'?<span className="badge gray">仅退款</span>:r[k]??'—'
           ):isMoneyCol?fmt(r[k]):r[k]??'—'}
          </td>
         );
        })}
        <td><ChevronRight size={15}/></td>
       <td><RecordDetailsButton record={r} /></td></tr>
      ))}
     </tbody>
    </table>
    {!filtered.length&&<div className="empty">当前条件下暂无{title}记录。</div>}
   </div>
   <div className="pagination">
    <span>共 {filtered.length} 条 · 点击行可查看单据详情</span>
    <div>
     <button disabled={pg===1} onClick={()=>setPg(v=>v-1)}>上一页</button>
     {pg} / {pageCount}
     <button disabled={pg>=pageCount} onClick={()=>setPg(v=>v+1)}>下一页</button>
    </div>
   </div>
  </section>
 );
}

export default function FinanceModules({page,refreshToken=0,payments=[]}:{page:string;refreshToken?:number;payments?:Row[]}){
 const planDetails=useRef<HTMLDetailsElement>(null);
 const [report,setReport]=useState<Report|null>(null),
  [reportScope,setReportScope]=useState(''),
  [error,setError]=useState(''),
  [store,setStore]=useState(''),
  [period,setPeriod]=useState('all'),
  [start,setStart]=useState(''),
  [end,setEnd]=useState(''),
  [active,setActive]=useState(0),
  [shippingSub,setShippingSub]=useState<'all'|'return_refund'|'partial_refund'>('all'),
  [refundFilter,setRefundFilter]=useState<RefundFilter>(ALL_REFUNDS),
  [cfNode,setCfNode]=useState<string|null>(null),
  [search,setSearch]=useState(''),
  [index,setIndex]=useState(1),
  [detail,setDetail]=useState<Row|null>(null),
  [reload,setReload]=useState(0);

 const def=definitions[page]||definitions.income;
 const isReceiptForecast=page==='receipt_forecast';
 const scope=new URLSearchParams({module:page,store,period,start,end}).toString();

 useEffect(()=>{
  setActive(0);setShippingSub('all');setRefundFilter(ALL_REFUNDS);setCfNode(null);setIndex(1);setSearch('');setDetail(null);
 },[page]);

 useEffect(()=>{setIndex(1)},[store,period,start,end,search,active,shippingSub,refundFilter,cfNode]);

 useEffect(()=>{
  const controller=new AbortController();
  setError('');
  loadDemoReport<Report>(page,store,period==='custom'?'all':period,controller.signal)
   .then(d=>{if(!controller.signal.aborted){setReport(period==='custom'?filterFinanceDateRange(d,start,end):d);setReportScope(scope)}})
   .catch(e=>{if(e.name!=='AbortError')setError(e.message)});
  return()=>controller.abort();
 },[scope,reload,refreshToken]);

 useEffect(()=>{
  if(!detail)return;
  const old=document.body.style.overflow;
  document.body.style.overflow='hidden';
  const close=(e:KeyboardEvent)=>{if(e.key==='Escape')setDetail(null)};
  addEventListener('keydown',close);
  return()=>{document.body.style.overflow=old;removeEventListener('keydown',close)};
 },[detail]);

 const isExpense=page==='firstmile'||page==='storage';
 const expenses=useExpenseRows(page,reload,refreshToken);
 const hasExpenses=isExpense&&expenses.rows.length>0;
 const rawMod:Module|undefined=hasExpenses?expenseModule(page,expenses.rows,{store,start,end}):report?.modules[page];
 const legacyMkt=!report?.modules.labor?report?.modules.marketing:undefined;
 let module:Module|undefined=page==='marketing'&&legacyMkt
  ?{
    ...legacyMkt,
    cards:legacyMkt.cards.filter(c=>c.key!=='salary'),
    rows:legacyMkt.rows.filter(r=>r.category!=='salary').map(r=>({channel:'TikTok Ads',...r})),
   }
  :page==='labor'&&!rawMod&&legacyMkt
   ?(()=>{
     const sRows=legacyMkt.rows.filter(r=>r.category==='salary').map(r=>({team:String(r.account||'运营团队'),headcount:'4 人',...r}));
     const sCard=legacyMkt.cards.find(c=>c.key==='salary');
     const amt=sCard?.amount||'0.00';
     return {
      cards:[
       {...(sCard||{}),key:'all',label:'人力成本总额',amount:amt,count:sRows.length,hint:'团队人力成本，已汇入公司成本'},
       {...(sCard||{}),key:'salary',label:'团队薪资',amount:amt,count:sRows.length,hint:'已确认团队人工费用'},
      ],
      rows:sRows,
     };
    })()
   :rawMod
    ?page==='shipping'&&rawMod.cards[0]?.key!=='completed'
     ?(()=>{
       const unsettledIds=new Set(
        (report?.modules.profit?.rows||report?.modules.income?.rows||[])
         .filter((o:Row)=>o.category==='unsettled')
         .map((o:Row)=>String(o.order_id||o.id))
       );
       const shipRows=(rawMod.rows||[])
        .filter(r=>r.category!=='customer_shipping'&&r.fee_type!=='customer_shipping')
        .map(r=>{
         const isUnsettled=r.category==='unsettled'||unsettledIds.has(String(r.order_id))||String(r.status).includes('待');
         const feeType=r.fee_type||(r.category==='return_shipping'||String(r.category_label).includes('退')?'return_shipping':'subsidy');
         return {
          ...r,
          fee_type:feeType,
          category:isUnsettled?'unsettled':'completed',
          category_label:feeType==='return_shipping'?'退货退款物流费用':'商家运费补贴',
          status:isUnsettled?'待核对':'已核对',
         };
        });
       const compRows=shipRows.filter(r=>r.category==='completed');
       const unsettledRows=shipRows.filter(r=>r.category==='unsettled');
       const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
       const c0=rawMod.cards[0];
       const zeroPrev=c0?.prev_amount!==undefined&&Number(c0.prev_amount)===0;
       const mkMom=(amtStr:string):MomInfo=>zeroPrev
        ?{prev_amount:'0.00',change_pct:Number(amtStr)===0?'0.00':null,trend_dir:Number(amtStr)>0?'up':'flat'}
        :{};
       const cAmt=sum(compRows);
       const uAmt=sum(unsettledRows);
       return {
        ...rawMod,
        cards:[
         {key:'completed',label:'已完成订单',amount:cAmt,count:compRows.length,hint:'已完成（已结算及已退款）订单的退货物流费用与商家运费补贴',...mkMom(cAmt)},
         {key:'unsettled',label:'未结算订单',amount:uAmt,count:unsettledRows.length,hint:'未结算订单的商家运费补贴与待核对物流费用',...mkMom(uAmt)},
        ],
        rows:shipRows,
       };
      })()
     :page==='commission'&&rawMod.cards[0]?.key!=='settled'
       ?(()=>{
         const normRows=(rawMod.rows||[]).map(r=>({
          ...r,
          category:(r.category==='settled'||r.category==='unsettled')
           ?r.category
           :(String(r.status).includes('待结算')?'unsettled':'settled'),
         }));
         const settledRows=normRows.filter(r=>r.category==='settled');
         const unsettledRows=normRows.filter(r=>r.category==='unsettled');
         const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
         const c0=rawMod.cards[0];
         const zeroPrev=c0?.prev_amount!==undefined&&Number(c0.prev_amount)===0;
         const mkMom=(amtStr:string):MomInfo=>zeroPrev
          ?{prev_amount:'0.00',change_pct:Number(amtStr)===0?'0.00':null,trend_dir:Number(amtStr)>0?'up':'flat'}
          :{};
         const sAmt=sum(settledRows);
         const uAmt=sum(unsettledRows);
         return {
          ...rawMod,
          cards:[
           {key:'settled',label:'已结算订单佣金',amount:sAmt,count:settledRows.length,hint:'已结算订单的平台技术服务费（6%）+ 达人带货佣金（8%）',...mkMom(sAmt)},
           {key:'unsettled',label:'未结算订单佣金',amount:uAmt,count:unsettledRows.length,hint:'未结算订单预估平台技术服务费（6%）+ 达人带货佣金（8%）',...mkMom(uAmt)},
          ],
          rows:normRows,
         };
        })()
      :page==='ad_cost'&&rawMod.cards[0]?.label!=='广告消耗'
      ?(()=>{
        const adRows=(rawMod.rows||[]).map(r=>{
         const isPaid=r.category==='paid'||r.status==='已结算'||r.status==='已付';
         return {
          ...r,
          category:isPaid?'paid':'pending',
          status:isPaid?'已付':'待付',
         };
        });
        const paidRows=adRows.filter(r=>r.category==='paid');
        const pendRows=adRows.filter(r=>r.category==='pending');
        const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
        const c0=rawMod.cards[0];
        const baseMom=c0?.prev_amount!==undefined?{prev_amount:c0.prev_amount,change_pct:c0.change_pct,trend_dir:c0.trend_dir}:{};
        const zeroMom=c0?.prev_amount!==undefined&&Number(c0.prev_amount)===0?{prev_amount:'0.00',change_pct:null,trend_dir:'up' as const}:{};
        return {
         ...rawMod,
         cards:[
          {key:'all',label:'广告消耗',amount:sum(adRows),count:adRows.length,hint:'已付广告消耗 + 待付广告消耗',...baseMom},
          {key:'paid',label:'已付',amount:sum(paidRows),count:paidRows.length,hint:'已结算并支付的广告投放消耗',...zeroMom},
          {key:'pending',label:'待付',amount:sum(pendRows),count:pendRows.length,hint:'计费中或待结算支付的广告投放消耗',...zeroMom},
         ],
         rows:adRows,
        };
       })()
      :page==='enterprise'&&rawMod.cards[1]?.label!=='办公室房租'
       ?(()=>{
         const entRows=(rawMod.rows||[]).map((r,idx)=>{
          const isRent=r.category==='rent'||String(r.purpose||'').includes('房租')||idx%2===0;
          return {
           ...r,
           category:isRent?'rent':'tax',
           category_label:isRent?'办公室房租':'税务成本',
           source:isRent?'行政物业台账':'税务合规台账',
           purpose:r.category==='rent'||r.category==='tax'?r.purpose:(isRent?'深圳总部跨境运营办公室租金分摊':'跨境站点增值税与企业税务合规申报'),
          };
         });
         const rentRows=entRows.filter(r=>r.category==='rent');
         const taxRows=entRows.filter(r=>r.category==='tax');
         const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
         const c0=rawMod.cards[0];
         const c1=rawMod.cards[1];
         const c2=rawMod.cards[2];
         const momFrom=(c?:Card):MomInfo=>c?.prev_amount!==undefined?{prev_amount:c.prev_amount,change_pct:c.change_pct,trend_dir:c.trend_dir}:{};
         return {
          ...rawMod,
          cards:[
           {key:'all',label:'公司成本',amount:sum(entRows),count:entRows.length,hint:'办公室房租 + 税务成本',...momFrom(c0)},
           {key:'rent',label:'办公室房租',amount:sum(rentRows),count:rentRows.length,hint:'办公场地租金、直播间租赁与物业水电分摊',...momFrom(c1)},
           {key:'tax',label:'税务成本',amount:sum(taxRows),count:taxRows.length,hint:'企业增值税、所得税与跨境 VAT 税务合规成本',...momFrom(c2)},
          ],
          rows:entRows,
         };
        })()
     :{
       ...rawMod,
       cards:page==='profit'&&rawMod.cards[0]?.label==='订单收入'
          ?(()=>{
            const c0=rawMod.cards[0];
            const c2=rawMod.cards[2]||rawMod.cards[1];
            const costAmt=(Number(c0.amount||0)-Number(c2.amount||0)).toFixed(2);
            const hasPrev=c0.prev_amount!==undefined&&c2.prev_amount!==undefined;
            const prevCost=hasPrev?Number(c0.prev_amount)-Number(c2.prev_amount):0;
            const diff=Number(costAmt)-prevCost;
            const trend_dir:'up'|'down'|'flat'=diff>0?'up':diff<0?'down':'flat';
            const change_pct=prevCost===0?(Number(costAmt)===0?'0.00':null):((diff/Math.abs(prevCost))*100).toFixed(2);
            return [
             {...c0,label:'企业收入',hint:'商品收入扣除退款'},
             {...c0,label:'公司成本',amount:costAmt,hint:'店铺成本 + 企业经营费用',...(hasPrev?{prev_amount:prevCost.toFixed(2),change_pct,trend_dir}:{})},
             {...c2,label:'企业利润',hint:'企业收入 − 公司成本'},
            ];
           })()
          :rawMod.cards.map(c=>{
         if(['专项预存与平台待结算','在途回款与专户预存'].includes(c.label)){
          return {...c,label:'外币电子钱包',hint:'PayPal 企业美金钱包 + Airwallex 广告外币钱包'};
         }
         return {...c,label:c.label.replace('企业成本','公司成本'),hint:c.hint?.replace('企业成本','公司成本')};
        }).filter(c=>page!=='business'||!['公司成本','企业收入','企业利润'].includes(c.label)),
       ...(page==='business'&&rawMod.refund_cost===undefined
        ?(()=>{
          const refRows=(rawMod.rows||[]).filter((r:Row)=>r.category==='refund');
          const calcRc=(r:Row)=>Number(r.refund||0)+(r.refund_type==='return_refund'?Number(r.return_shipping||0):0);
          const totalRc=refRows.reduce((a:number,r:Row)=>a+calcRc(r),0).toFixed(2);
          return {
           refund_cost:totalRc,
           stores_perf:(rawMod.stores_perf||[]).map(sp=>({
            ...sp,
            refund_cost:sp.refund_cost??refRows.filter((r:Row)=>r.store===sp.store).reduce((a:number,r:Row)=>a+calcRc(r),0).toFixed(2),
           })),
          };
         })()
        :{}),
      }
    :page==='storage'&&report?.demo
     ?(()=>{
       const allWh:Row[]=[
        {id:'DEMO-WH-006',store:'英国示例店',date:'2026-11-06',category:'handling',category_label:'出入库与操作费',warehouse:'曼彻斯特退件仓 (UK-03)',volume:'退货质检换标 320 件',unit_price:'¥2.80 / 件',owner:'周宁',amount:'896.00',status:'待结算',note:'海外仓退件质检与换标操作费'},
        {id:'DEMO-WH-005',store:'美国示例店',date:'2026-11-05',category:'rent',category_label:'海外仓仓租',warehouse:'宁波集货中转仓 (CN-NB)',volume:'65 CBM · 15天',unit_price:'¥12.00 / CBM',owner:'周宁',amount:'780.00',status:'已核对',note:'国内集货中转仓短期周转仓租'},
        {id:'DEMO-WH-004',store:'英国示例店',date:'2026-11-04',category:'rent',category_label:'海外仓仓租',warehouse:'伦敦费利克斯托仓 (UK-02)',volume:'18 托盘 · 30天',unit_price:'¥80.00 / 托',owner:'周宁',amount:'1440.00',status:'已结算',note:'英国海外仓月度托盘仓租'},
        {id:'DEMO-WH-003',store:'美国示例店',date:'2026-11-03',category:'handling',category_label:'出入库与操作费',warehouse:'美东新泽西合作仓 (NJ-01)',volume:'拆柜入库 1,600 件',unit_price:'¥0.95 / 件',owner:'周宁',amount:'1520.00',status:'已核对',note:'整柜到仓卸货拆托与上架费'},
        {id:'DEMO-WH-002',store:'英国示例店',date:'2026-11-02',category:'handling',category_label:'出入库与操作费',warehouse:'伦敦费利克斯托仓 (UK-02)',volume:'1,400 件上架贴标',unit_price:'¥0.85 / 件',owner:'周宁',amount:'1190.00',status:'已结算',note:'英区备货入库贴标与盘点费'},
        {id:'DEMO-WH-001',store:'美国示例店',date:'2026-11-01',category:'rent',category_label:'海外仓仓租',warehouse:'洛杉矶自营海外仓 (LA-01)',volume:'28 托盘 · 30天',unit_price:'¥60.00 / 托',owner:'周宁',amount:'1680.00',status:'已结算',note:'美西主力海外仓标准托盘月度仓租'},
       ].filter(r=>(!store||r.store===store)&&(!start||String(r.date)>=start)&&(!end||String(r.date)<=end));
       const rentRows=allWh.filter(r=>r.category==='rent');
       const handRows=allWh.filter(r=>r.category==='handling');
       const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
       return {
        cards:[
         {key:'all',label:'仓储成本总额',amount:sum(allWh),count:allWh.length,hint:'海外仓仓租 + 出入库与库内操作费'},
         {key:'rent',label:'海外仓仓租',amount:sum(rentRows),count:rentRows.length,hint:'按托盘/立方米计收的周期仓租'},
         {key:'handling',label:'出入库与操作费',amount:sum(handRows),count:handRows.length,hint:'拆柜上架、贴标换标与退件质检费'},
        ],
        rows:allWh,
       };
      })()
     :page==='commission'&&!rawMod&&report
      ?(()=>{
        const ordRows=report.modules.profit?.rows||[];
        const commRows:Row[]=[];
        for(const r of ordRows){
         const commCat=r.category==='unsettled'?'unsettled':'settled';
         if(Number(r.platform_fee||0)>0){
          commRows.push({
           id:`${r.id}-PFEE`,
           order_id:r.order_id,
           store:r.store,
           date:r.date,
           sku:r.sku,
           product:r.product,
           category:commCat,
           category_label:'平台技术服务费',
           income:r.income,
           rate_label:'6.0%',
           amount:r.platform_fee,
           status:r.category==='settled'?'已扣费':r.category==='refund'?'部分冲回':'待结算预估',
           note:'TikTok Shop 平台技术服务费（按有效商品净收入 6% 计提）',
          });
         }
         if(Number(r.affiliate||0)>0){
          commRows.push({
           id:`${r.id}-AFF`,
           order_id:r.order_id,
           store:r.store,
           date:r.date,
           sku:r.sku,
           product:r.product,
           category:commCat,
           category_label:'达人带货佣金',
           income:r.income,
           rate_label:'8.0%',
           amount:r.affiliate,
           status:r.category==='settled'?'已结算分佣':r.category==='refund'?'部分结算':'待结算分佣',
           note:'TikTok 联盟达人短视频/直播带货佣金（按有效商品净收入 8% 计提）',
          });
         }
        }
        commRows.sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.id).localeCompare(String(a.id)));
        const settledRows=commRows.filter(r=>r.category==='settled');
        const unsettledRows=commRows.filter(r=>r.category==='unsettled');
        const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
        return {
         cards:[
          {key:'settled',label:'已结算订单佣金',amount:sum(settledRows),count:settledRows.length,hint:'已结算订单的平台技术服务费（6%）+ 达人带货佣金（8%）'},
          {key:'unsettled',label:'未结算订单佣金',amount:sum(unsettledRows),count:unsettledRows.length,hint:'未结算订单预估平台技术服务费（6%）+ 达人带货佣金（8%）'},
         ],
         rows:commRows,
        };
       })()
      :page==='ad_cost'&&!rawMod&&report
       ?(()=>{
         const ordRows=(report.modules.profit?.rows||[]).filter(r=>r.category!=='refund');
         const adRows:Row[]=ordRows.map(r=>{
          const seq=Number(String(r.id).split('-').pop()||1);
          const isProd=Math.floor(seq/2)%2===0;
          const isPaid=r.category==='settled';
          const amt=(Number(r.gross||0)*(isProd?0.12:0.15)).toFixed(2);
          const roas=Number(amt)>0?(Number(r.income||0)/Number(amt)).toFixed(2):'0.00';
          return {
           id:String(r.id).replace('TT','AD'),
           order_id:r.order_id,
           store:r.store,
           date:r.date,
           sku:r.sku,
           product:r.product,
           category:isPaid?'paid':'pending',
           category_label:isProd?'商品与短视频投流':'直播与达人投流',
           campaign:`${r.product} · ${isProd?'商品卡与短视频引流':'达人 Spark Ads 加热'}`,
           account:`TT-ADS-${String(r.store).includes('美国')?'US':'UK'}-01`,
           roas:`${roas}x`,
           owner:isProd?'陈悦':'林晓',
           amount:amt,
           status:isPaid?'已付':'待付',
           note:'按店铺与推广计划归集的广告投放消耗成本',
          };
         }).sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.id).localeCompare(String(a.id)));
         const paidRows=adRows.filter(r=>r.category==='paid');
         const pendRows=adRows.filter(r=>r.category==='pending');
         const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
         return {
          cards:[
           {key:'all',label:'广告消耗',amount:sum(adRows),count:adRows.length,hint:'已付广告消耗 + 待付广告消耗'},
           {key:'paid',label:'已付',amount:sum(paidRows),count:paidRows.length,hint:'已结算并支付的广告投放消耗'},
           {key:'pending',label:'待付',amount:sum(pendRows),count:pendRows.length,hint:'计费中或待结算支付的广告投放消耗'},
          ],
          rows:adRows,
         };
        })()
       :page==='refund_cost'&&!rawMod&&report
        ?(()=>{
          const ordRows=(report.modules.profit?.rows||report.modules.goods?.rows||[]).filter(r=>r.category==='refund');
          const rcRows:Row[]=ordRows.map(r=>{
           const isRet=r.refund_type==='return_refund';
           const merchantDeduct=Number(r.refund||0);
           const returnFee=isRet?Number(r.return_shipping||0):0;
           const rcAmt=(merchantDeduct+returnFee).toFixed(2);
           return {
            id:`${r.id}-RC`,
            order_id:r.order_id,
            store:r.store,
            date:r.date,
            sku:r.sku,
            product:r.product,
            quantity:r.quantity,
            category:isRet?'return_refund':'no_return',
            category_label:isRet?'退货退款':'仅退款 / 部分退款',
            refund_type:r.refund_type,
            refund_type_label:r.refund_type_label,
            gross:r.gross,
            merchant_deduct:merchantDeduct.toFixed(2),
            return_fee:returnFee.toFixed(2),
            cost_formula:isRet?'扣除商家付费金额 + 运费':'扣除商家付费金额',
            amount:rcAmt,
            status:r.status,
            note:isRet?'退货退款：扣除商家的付费金额 + 运费':'仅退款/部分退款：扣除商家的付费金额',
           };
          }).sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.id).localeCompare(String(a.id)));
          const noRetRows=rcRows.filter(r=>r.category==='no_return');
          const retRows=rcRows.filter(r=>r.category==='return_refund');
          const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
          return {
           cards:[
            {key:'all',label:'退款成本总额',amount:sum(rcRows),count:rcRows.length,hint:'仅退款/部分退款（扣除商家付费金额）+ 退货退款（扣除商家付费金额 + 运费）'},
            {key:'no_return',label:'仅退款 / 部分退款',amount:sum(noRetRows),count:noRetRows.length,hint:'扣除商家的付费金额（含仅退款与部分退款）'},
            {key:'return_refund',label:'退货退款',amount:sum(retRows),count:retRows.length,hint:'扣除商家的付费金额 + 运费'},
           ],
           rows:rcRows,
          };
         })()
        :page==='cashflow_payables'&&report?.demo
         ?(()=>{
           const allAp:Row[]=[
            {id:'AP-20261109-01',date:'2026-11-09',due_date:'2026-11-20',store:'英国示例店',category:'operating',category_label:'报销与运营待付',payee:'TikTok Ads 账单中心 / 行政部',purpose:'英区 Spark Ads 投流账单核销与办公设备尾款',pay_account:'Airwallex 广告外币钱包',orig_currency:'USD',orig_amount:'1850.00',fx_rate:'7.12',orig_label:'$1,850.00 (USD)',amount:'13172.00',ref_doc:'DEMO-MKT-006',owner:'陈悦',priority:'常规账期',status:'待到期支付',note:'企业待付款项（报销与运营待付）：应付到期日 2026-11-20'},
            {id:'AP-20261108-02',date:'2026-11-08',due_date:'2026-11-19',store:'美国示例店',category:'operating',category_label:'报销与运营待付',payee:'林晓（达人运营部）',purpose:'美区达人样品顺丰国际件及达人拜访交通餐补汇总',pay_account:'企业支付宝主钱包',orig_currency:'CNY',orig_amount:'5680.00',fx_rate:'1.00',orig_label:'¥5,680.00 (CNY)',amount:'5680.00',ref_doc:'PAY-20261019-D4E5F6',owner:'林晓',priority:'常规账期',status:'待出纳打款',note:'企业待付款项（报销与运营待付）：应付到期日 2026-11-19'},
            {id:'AP-20261108-01',date:'2026-11-08',due_date:'2026-11-18',store:'英国示例店',category:'supply_chain',category_label:'采购与物流待付',payee:'宁波远山生活用品厂',purpose:'英区冬季保温杯大货批次 70% 验收尾款',pay_account:'工商银行供应链一般户',orig_currency:'CNY',orig_amount:'68000.00',fx_rate:'1.00',orig_label:'¥68,000.00 (CNY)',amount:'68000.00',ref_doc:'DEMO-PO-005',owner:'周宁',priority:'需提前调拨',status:'待到期支付',note:'企业待付款项（采购与物流待付）：应付到期日 2026-11-18'},
            {id:'AP-20261107-01',date:'2026-11-07',due_date:'2026-11-18',store:'美国示例店',category:'supply_chain',category_label:'采购与物流待付',payee:'宁波远山生活用品厂',purpose:'美区黑五桌面收纳盒加急补货批次 30% 预付款',pay_account:'招商银行基本户',orig_currency:'CNY',orig_amount:'55800.00',fx_rate:'1.00',orig_label:'¥55,800.00 (CNY)',amount:'55800.00',ref_doc:'PAY-20261021-A1B2C3',owner:'周宁',priority:'需提前调拨',status:'财务审批中',note:'企业待付款项（采购与物流待付）：应付到期日 2026-11-18'},
            {id:'AP-20261106-01',date:'2026-11-06',due_date:'2026-11-16',store:'英国示例店',category:'operating',category_label:'报销与运营待付',payee:'UK Creator Agency Ltd',purpose:'英区本土达人黑五预热短视频拍摄二期合作尾款',pay_account:'PayPal 企业美金钱包',orig_currency:'USD',orig_amount:'1200.00',fx_rate:'7.12',orig_label:'$1,200.00 (USD)',amount:'8544.00',ref_doc:'KOL-UK-1106',owner:'林晓',priority:'本周待付',status:'待到期支付',note:'企业待付款项（报销与运营待付）：应付到期日 2026-11-16'},
            {id:'AP-20261105-01',date:'2026-11-05',due_date:'2026-11-15',store:'美国示例店',category:'operating',category_label:'报销与运营待付',payee:'深圳园区物业 / 社保代扣户',purpose:'11 月中旬办公室租金分摊与员工五险一金固定扣款',pay_account:'招商银行基本户',orig_currency:'CNY',orig_amount:'28600.00',fx_rate:'1.00',orig_label:'¥28,600.00 (CNY)',amount:'28600.00',ref_doc:'PAY-20261021-P6Q7R8',owner:'梅清',priority:'固定扣款日',status:'财务审批中',note:'企业待付款项（报销与运营待付）：应付到期日 2026-11-15'},
            {id:'AP-20261104-01',date:'2026-11-04',due_date:'2026-11-14',store:'英国示例店',category:'supply_chain',category_label:'采购与物流待付',payee:'曼彻斯特退件仓 (UK-03)',purpose:'英区海外仓 11 月上旬退件质检与换标操作费',pay_account:'PingPong 跨境英镑户',orig_currency:'GBP',orig_amount:'650.00',fx_rate:'9.05',orig_label:'£650.00 (GBP)',amount:'5882.50',ref_doc:'DEMO-WH-006',owner:'周宁',priority:'本周待付',status:'待核对打款',note:'企业待付款项（采购与物流待付）：应付到期日 2026-11-14'},
            {id:'AP-20261103-01',date:'2026-11-03',due_date:'2026-11-13',store:'美国示例店',category:'supply_chain',category_label:'采购与物流待付',payee:'上海跨海物流有限公司',purpose:'宁波→洛杉矶头程整柜海运费尾款 ($4,200)',pay_account:'工商银行供应链一般户',orig_currency:'USD',orig_amount:'4200.00',fx_rate:'7.12',orig_label:'$4,200.00 (USD)',amount:'29904.00',ref_doc:'PAY-20261018-G7H8I9',owner:'周宁',priority:'临近到期',status:'待出纳打款',note:'企业待付款项（采购与物流待付）：应付到期日 2026-11-13'},
            {id:'AP-20261102-01',date:'2026-11-02',due_date:'2026-11-12',store:'英国示例店',category:'operating',category_label:'报销与运营待付',payee:'陈悦（跨境广告投放组）',purpose:'英区直播间场地租赁与样品国际快递垫付报销',pay_account:'企业支付宝主钱包',orig_currency:'CNY',orig_amount:'3420.00',fx_rate:'1.00',orig_label:'¥3,420.00 (CNY)',amount:'3420.00',ref_doc:'DEMO-REIM-002',owner:'林晓',priority:'本周待付',status:'待出纳打款',note:'企业待付款项（报销与运营待付）：应付到期日 2026-11-12'},
            {id:'AP-20261101-01',date:'2026-11-01',due_date:'2026-11-11',store:'美国示例店',category:'supply_chain',category_label:'采购与物流待付',payee:'义乌轻量杯业',purpose:'便携保温杯定制彩盒与硅胶圈辅料批次尾款',pay_account:'工商银行供应链一般户',orig_currency:'CNY',orig_amount:'18600.00',fx_rate:'1.00',orig_label:'¥18,600.00 (CNY)',amount:'18600.00',ref_doc:'DEMO-PO-004',owner:'周宁',priority:'临近到期',status:'待出纳打款',note:'企业待付款项（采购与物流待付）：应付到期日 2026-11-11'},
           ].filter(r=>(!store||r.store===store)&&(!start||String(r.date)>=start)&&(!end||String(r.date)<=end));
           const scRows=allAp.filter(r=>r.category==='supply_chain');
           const opRows=allAp.filter(r=>r.category==='operating');
           const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
           return {
            cards:[
             {key:'all',label:'企业待付款总额',amount:sum(allAp),count:allAp.length,hint:'采购与物流待付 + 报销与运营待付（含待审批与待打款）'},
             {key:'supply_chain',label:'采购与物流待付',amount:sum(scRows),count:scRows.length,hint:'工厂采购尾款、头程整柜海运费与海外仓账单'},
             {key:'operating',label:'报销与运营待付',amount:sum(opRows),count:opRows.length,hint:'员工日常报销、海外达人合作款、办公室房租与社保'},
            ],
            rows:allAp,
           };
          })()
         :page==='cashflow_receivables'&&report?.demo
          ?(()=>{
            const allAr:Row[]=[
             {id:'AR-20261109-01',date:'2026-11-09',expected_date:'2026-11-22',store:'英国示例店',category:'platform_settlement',category_label:'平台待结算回款',payer:'TikTok Shop 英区平台',purpose:'英区黑五预热周妥投订单平台保证金与货款释放',receive_account:'PingPong 跨境英镑户',orig_currency:'GBP',orig_amount:'2900.00',fx_rate:'9.05',orig_label:'£2,900.00 (GBP)',amount:'26245.00',ref_doc:'EST-SET-UK1122',owner:'陈悦',priority:'T+7 账期',status:'待平台释放',note:'企业待收款项（平台待结算回款）：预计到账日 2026-11-22'},
             {id:'AR-20261108-02',date:'2026-11-08',expected_date:'2026-11-21',store:'美国示例店',category:'platform_settlement',category_label:'平台待结算回款',payer:'TikTok Shop 美区平台',purpose:'黑五大促首波妥投订单账期释放回款（约 $7,200）',receive_account:'万里汇 WorldFirst 美金户',orig_currency:'USD',orig_amount:'7200.00',fx_rate:'7.12',orig_label:'$7,200.00 (USD)',amount:'51264.00',ref_doc:'EST-SET-US1121',owner:'陈悦',priority:'大促回款波峰',status:'待平台释放',note:'企业待收款项（平台待结算回款）：预计到账日 2026-11-21'},
             {id:'AR-20261108-01',date:'2026-11-08',expected_date:'2026-11-18',store:'英国示例店',category:'in_transit_other',category_label:'提现在途与退税应收',payer:'上海跨海物流 / 货运保险理赔',purpose:'上月英区海运整柜外箱受潮货损保险核定理赔款',receive_account:'工商银行供应链一般户',orig_currency:'CNY',orig_amount:'8400.00',fx_rate:'1.00',orig_label:'¥8,400.00 (CNY)',amount:'8400.00',ref_doc:'CLM-UK-1108',owner:'周宁',priority:'理赔已确认',status:'待入账核销',note:'企业待收款项（提现在途与退税应收）：预计到账日 2026-11-18'},
             {id:'AR-20261107-01',date:'2026-11-07',expected_date:'2026-11-15',store:'美国示例店',category:'in_transit_other',category_label:'提现在途与退税应收',payer:'WorldFirst 万里汇结汇通道',purpose:'万里汇美金提现结汇 T+1 在途待落账资金',receive_account:'招商银行基本户',orig_currency:'USD',orig_amount:'3200.00',fx_rate:'7.12',orig_label:'$3,200.00 (USD)',amount:'22784.00',ref_doc:'WD-WF-1107',owner:'梅清',priority:'提现在途',status:'提现在途',note:'企业待收款项（提现在途与退税应收）：预计到账日 2026-11-15'},
             {id:'AR-20261106-01',date:'2026-11-06',expected_date:'2026-11-16',store:'英国示例店',category:'platform_settlement',category_label:'平台待结算回款',payer:'TikTok Shop 英区平台',purpose:'英区双十一周妥投订单预计回款（约 £2,600）',receive_account:'PingPong 跨境英镑户',orig_currency:'GBP',orig_amount:'2600.00',fx_rate:'9.05',orig_label:'£2,600.00 (GBP)',amount:'23530.00',ref_doc:'EST-SET-UK1116',owner:'陈悦',priority:'高确定性',status:'待平台释放',note:'企业待收款项（平台待结算回款）：预计到账日 2026-11-16'},
             {id:'AR-20261105-01',date:'2026-11-05',expected_date:'2026-11-14',store:'美国示例店',category:'in_transit_other',category_label:'提现在途与退税应收',payer:'国家税务总局出口退税专户',purpose:'10 月份跨境电商阳光报关批次出口退税应收款',receive_account:'招商银行基本户',orig_currency:'CNY',orig_amount:'24600.00',fx_rate:'1.00',orig_label:'¥24,600.00 (CNY)',amount:'24600.00',ref_doc:'TAX-REF-1105',owner:'梅清',priority:'退税已批复',status:'待国库拨付',note:'企业待收款项（提现在途与退税应收）：预计到账日 2026-11-14'},
             {id:'AR-20261104-01',date:'2026-11-04',expected_date:'2026-11-13',store:'英国示例店',category:'platform_settlement',category_label:'平台待结算回款',payer:'TikTok Shop 英区平台',purpose:'英区旅行洗漱包爆款视频带货待结算账单',receive_account:'PingPong 跨境英镑户',orig_currency:'GBP',orig_amount:'2200.00',fx_rate:'9.05',orig_label:'£2,200.00 (GBP)',amount:'19910.00',ref_doc:'EST-SET-UK1113',owner:'陈悦',priority:'T+7 账期',status:'待平台释放',note:'企业待收款项（平台待结算回款）：预计到账日 2026-11-13'},
             {id:'AR-20261103-01',date:'2026-11-03',expected_date:'2026-11-12',store:'美国示例店',category:'platform_settlement',category_label:'平台待结算回款',payer:'TikTok Shop 美区平台',purpose:'美区未结算妥投订单批次释放（关联 DEMO-TT-0003 等）',receive_account:'万里汇 WorldFirst 美金户',orig_currency:'USD',orig_amount:'5400.00',fx_rate:'7.12',orig_label:'$5,400.00 (USD)',amount:'38448.00',ref_doc:'EST-SET-US1112',owner:'陈悦',priority:'高确定性',status:'待平台释放',note:'企业待收款项（平台待结算回款）：预计到账日 2026-11-12'},
             {id:'AR-20261102-01',date:'2026-11-02',expected_date:'2026-11-11',store:'英国示例店',category:'in_transit_other',category_label:'提现在途与退税应收',payer:'PingPong 跨境清算通道',purpose:'英区店铺已发起提现、银行通道清算在途款项',receive_account:'招商银行基本户',orig_currency:'GBP',orig_amount:'1800.00',fx_rate:'9.05',orig_label:'£1,800.00 (GBP)',amount:'16290.00',ref_doc:'WD-PP-1102',owner:'梅清',priority:'提现在途',status:'提现在途',note:'企业待收款项（提现在途与退税应收）：预计到账日 2026-11-11'},
             {id:'AR-20261101-01',date:'2026-11-01',expected_date:'2026-11-11',store:'美国示例店',category:'platform_settlement',category_label:'平台待结算回款',payer:'TikTok Shop 美区平台',purpose:'美区 11 月初妥投订单首批待释放结算款',receive_account:'万里汇 WorldFirst 美金户',orig_currency:'USD',orig_amount:'4800.00',fx_rate:'7.12',orig_label:'$4,800.00 (USD)',amount:'34176.00',ref_doc:'EST-US-1101',owner:'陈悦',priority:'T+7 账期',status:'待平台释放',note:'企业待收款项（平台待结算回款）：预计到账日 2026-11-11'},
            ].filter(r=>(!store||r.store===store)&&(!start||String(r.date)>=start)&&(!end||String(r.date)<=end));
            const platRows=allAr.filter(r=>r.category==='platform_settlement');
            const trRows=allAr.filter(r=>r.category==='in_transit_other');
            const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
            return {
             cards:[
              {key:'all',label:'企业待收款总额',amount:sum(allAr),count:allAr.length,hint:'平台待结算回款 + 提现在途与退税应收'},
              {key:'platform_settlement',label:'平台待结算回款',amount:sum(platRows),count:platRows.length,hint:'TikTok Shop 美英站点已妥投待账期释放回款'},
              {key:'in_transit_other',label:'提现在途与退税应收',amount:sum(trRows),count:trRows.length,hint:'跨境收款户提现在途资金、出口退税及供应商赔付退回'},
             ],
             rows:allAr,
            };
           })()
        :undefined;
 const isRefundCost=page==='refund_cost';
 if(isRefundCost&&module&&module.rows.some(r=>!REFUND_STAGES.some(stage=>stage.key===r.stage_key))){
  Object.assign(module,enrichRefundCostMod(module));
 }
 if(page==='marketing'&&module&&module.cards[0]?.label!=='店铺广告费用'){
  const mktRows=(module.rows||[]).map((r,idx)=>{
   const isStoreAd=r.category==='store_ad'||r.category==='recharge'||idx%2===0;
   return {
    ...r,
    category:isStoreAd?'store_ad':'other_ad',
    category_label:isStoreAd?'店铺广告费用':'其他广告费用',
    channel:isStoreAd?'TikTok Shop 站内投流':'达人宣发与站外推广',
    status:r.status==='待入账'?'待核对':(r.status==='已入账'?'已结算':r.status),
   };
  });
  const storeAdRows=mktRows.filter(r=>r.category==='store_ad');
  const otherAdRows=mktRows.filter(r=>r.category==='other_ad');
  const sum=(arr:Row[])=>arr.reduce((a,b)=>a+Number(b.amount||0),0).toFixed(2);
  const c0=module.cards[0];
  const c1=module.cards[1];
  const momFrom=(c?:Card):MomInfo=>c?.prev_amount!==undefined?{prev_amount:c.prev_amount,change_pct:c.change_pct,trend_dir:c.trend_dir}:{};
  Object.assign(module,{
   cards:[
    {key:'store_ad',label:'店铺广告费用',amount:sum(storeAdRows),count:storeAdRows.length,hint:'各店铺商品卡、短视频投流与直播间加热等直接广告费用',...momFrom(c0)},
    {key:'other_ad',label:'其他广告费用',amount:sum(otherAdRows),count:otherAdRows.length,hint:'品牌宣发、达人公关、站外引流与素材制作等其他广告费用',...momFrom(c1)},
   ],
   rows:mktRows,
  });
 }
 const requests=routedRows(payments,page);
 const linked=requests.filter(r=>(!store||r.store===store)&&(!start||r.date>=start)&&(!end||r.date<=end));
 if(module&&linked.length)module=mergeCostRows(module,linked);
 const isCashflow=page==='cashflow';
 const plan=isCashflow?report?.modules.cashflow_plan:undefined;
 const detailModule=plan??module;
 const refundCardKey=refundFilter.kind==='refund_only'||refundFilter.kind==='partial_refund'?'no_return':refundFilter.kind;
 const selected=(isRefundCost?detailModule?.cards.find(card=>card.key===refundCardKey):detailModule?.cards[active])||detailModule?.cards[0];
 const refundTypeRows=isRefundCost?(module?.rows||[]).filter(row=>matchesRefundType(row,refundFilter.kind)):[];
 const refundStageLabel=REFUND_STAGES.find(stage=>stage.key===refundFilter.stage)?.label;
 const refundDetailLabel=[
  refundFilter.kind==='all'?'退款成本':REFUND_LABELS[refundFilter.kind],
  refundStageLabel,
 ].filter(Boolean).join(' · ');
 const isPlanTransfer=isCashflow&&selected?.key==='reserve_transfer';
 const tableColumns=isPlanTransfer?[
  ['due_date','最晚到位日期'],['category_label','资金安排'],['account','转出与到账账户'],['ref_doc','关联付款'],
  ['orig_amount','转出金额'],['target_amount','到账 / 待补金额'],['note','缺口依据'],['status','状态'],
 ]:isCashflow?definitions.cashflow_plan.columns:def.columns;
 const isReturnShipping=page==='_disabled_shipping_sub'&&selected?.key==='return_shipping';
 const rows=(isRefundCost?refundTypeRows:(detailModule?.rows||[])).filter(r=>
  (isRefundCost
   ?refundFilter.stage==='all'||r.stage_key===refundFilter.stage
   :!selected||selected.key==='all'||r.category===selected.key||r.group===selected.key)
  &&(!isReturnShipping||shippingSub==='all'||r.refund_type===shippingSub)
  &&(!cfNode||r.from_id===cfNode||r.to_id===cfNode||r.node_id===cfNode)
  &&Object.values(r).filter(v=>typeof v!=='object').join(' ').toLowerCase().includes(search.toLowerCase()));
 const rowsTotal=rows.reduce((acc,r)=>acc+Number(r.amount||0),0);
 const icons=[Package,Wallet,ChartNoAxesCombined];
 const meta=report?.period_meta;
 const groupSpec=['business','income','receipt_forecast','goods','shipping','commission','ad_cost','refund_cost'].includes(page)
  ?{parentId:'business',parentLabel:'店铺总览',caption:'店铺总览 · 二级界面切换',items:[{id:'business',label:'店铺总览',isParent:true},{id:'income',label:'订单收入'},{id:'receipt_forecast',label:'预计回款收入'},{id:'goods',label:'商品成本'},{id:'shipping',label:'物流费用'},{id:'commission',label:'平台佣金'},{id:'ad_cost',label:'广告成本'},{id:'refund_cost',label:'退款成本'}]}
  :['profit','enterprise','procurement','reimbursement','firstmile','storage','marketing','labor'].includes(page)
   ?{parentId:'profit',parentLabel:'企业利润',caption:'企业利润 · 二级界面切换',items:[{id:'profit',label:'企业利润',isParent:true},{id:'enterprise',label:'公司成本'},{id:'procurement',label:'采购成本'},{id:'reimbursement',label:'报销成本'},{id:'firstmile',label:'头程整柜物流费用'},{id:'storage',label:'仓储成本'},{id:'marketing',label:'广告成本'},{id:'labor',label:'人力成本'}]}
   :['cashflow','accounts','cashflow_ledger','cashflow_payables','cashflow_receivables'].includes(page)
    ?{parentId:'cashflow',parentLabel:'企业现金流',caption:'企业现金流 · 二级界面切换',items:[{id:'cashflow',label:'企业现金流',isParent:true},{id:'accounts',label:'账户与银行卡'},{id:'bank_connections',label:'银行与平台接入'},{id:'cashflow_ledger',label:'资金流转轨迹'},{id:'cashflow_payables',label:'企业待付款'},{id:'cashflow_receivables',label:'企业待收款'}]}
    :null;
 const isSubpage=Boolean(groupSpec&&page!==groupSpec.parentId);

 return (
  <div className="commerce finance-modules">
   {report?.demo&&!hasExpenses&&!isExpense&&<div className="notice"><Wallet size={17}/><strong>示例台账</strong><span>{
    ['profit','enterprise','reimbursement','cashflow','accounts','cashflow_ledger','cashflow_payables'].includes(page)
     ?'包含演示底账与报销付款中心同步的单据。'
     :'以下为用于演示的订单及费用。'
   }</span></div>}
   {groupSpec&&(
    <div className="subpage-bar" role="navigation" aria-label={groupSpec.caption}>
     <span className="subpage-caption">{groupSpec.caption}</span>
     <div className="subpage-tabs">
      {groupSpec.items.map(item=>(
       <button
        key={item.id}
        type="button"
        aria-current={page===item.id?'page':undefined}
        className={'subpage-tab '+(page===item.id?'active':'')+(item.isParent?' parent-tab':'')}
        onClick={()=>{location.hash=item.id}}
       >
        {item.label}
        {!item.isParent&&<small>二级</small>}
       </button>
      ))}
     </div>
    </div>
   )}
   <section className="hero">
    <div>
     <div className="eyebrow">FINANCE / {isSubpage?`${groupSpec!.parentLabel} / ${def.title}`:def.title}</div>
     <h1>{def.title}</h1>
     <p>{def.description}</p>
    </div>
    <div className="actions">
     {isSubpage&&(
      <button type="button" onClick={()=>{location.hash=groupSpec!.parentId}}>
       <ArrowLeft size={16}/>返回{groupSpec!.parentLabel}
      </button>
     )}
     <button onClick={()=>setReload(v=>v+1)}><RefreshCw size={16}/>刷新数据</button>
    </div>
   </section>

   {isExpense&&<ExpenseImport key={page} kind={page} onSaved={()=>{setReload(v=>v+1);setActive(0);setStore('');setStart('');setEnd('');setPeriod('all');setSearch('');setIndex(1)}}/>}
   {isExpense&&<div className="notice"><Wallet size={17}/><strong>{expenses.loading?'读取中':expenses.error?'数据暂不可用':hasExpenses?'上传费用':'示例台账'}</strong><span>{hasExpenses?'按计费日期和店铺筛选已保存的费用。':expenses.error?'请点击刷新数据重试。':'上传前展示示例费用；上传成功后展示实际导入的费用。'}</span></div>}
   <div className="commerce-filters card">
    <DateRangeFilter start={start||(meta?.current_start??'')} end={end||(meta?.current_end??'')} referenceDate={requests.length?requests.reduce((last,r)=>r.date>last?r.date:last,hasExpenses?expenses.rows.reduce((last,r)=>r.date>last?r.date:last,''):report?.latest_date||''):hasExpenses?expenses.rows.reduce((latest,row)=>row.date>latest?row.date:latest,''):report?.latest_date||'2026-11-09'} onChange={range=>{setStart(range.start);setEnd(range.end);setPeriod(requests.length&&range.period!=='all'?'custom':range.period)}}/>
    <label>
     店铺
     <select aria-label="店铺筛选" value={store} onChange={e=>setStore(e.target.value)}>
      <option value="">全部店铺</option>
      {Array.from(new Set([...(hasExpenses?expenses.rows.map(row=>String(row.store)):report?.stores||[]),...requests.map(r=>r.store)])).filter(Boolean).map(s=><option key={s}>{s}</option>)}
     </select>
    </label>

    <button onClick={()=>{setStore('');setStart('');setEnd('');setPeriod('all');setSearch('');setShippingSub('all');setRefundFilter(ALL_REFUNDS);setCfNode(null)}}>重置</button>
    <span className="filter-caption">
     {period==='custom'?`当前 ${start} 至 ${end}${isCashflow?' · 余额为当前快照，资金计划仍面向未来':''}`:isCashflow?'日期用于筛选待收款和待付款。资金计划从今天起推演。':isReceiptForecast?'统计周期筛选未结算订单；历史样本取至所选结束日期。':meta?(
      <span className="period-compare-hint">
       <CalendarDays size={13}/>
       当前 {meta.current_start.slice(5)} ~ {meta.current_end.slice(5)}（{meta.days}天）{page!=='accounts'&&` · 环比上一周期 ${meta.previous_start.slice(5)} ~ ${meta.previous_end.slice(5)}`}
      </span>
     ):['business','cashflow','accounts'].includes(page)?'当前展示全部日期汇总数据':['income','goods'].includes(page)?'下方按分类分栏完整罗列明细':'点击下方卡片，切换对应列表'}
    </span>
   </div>

   {error&&<div role="alert" className="error">{error}</div>}
   {isExpense&&(expenses.error||expenses.loading)?<div className="empty" role={expenses.error?'alert':'status'}>{expenses.error||'正在读取费用…'}</div>:isReceiptForecast?(
    error?null:reportScope!==scope?<div className="empty" role="status">正在读取预计回款数据…</div>:
    report?.modules.receipt_forecast?<ReceiptForecast forecast={report.modules.receipt_forecast} historyEnd={meta?.current_end} query={search} onQueryChange={setSearch}/>:
    <div className="empty" role="status">暂无预计回款示例数据。</div>
   ):!module?<div className="empty">{report?'暂无可用数据':'正在读取数据…'}</div>:(()=>{
    if(page==='accounts'){
     const accounts=module.accounts_list??(module.rows as AccountRow[]);
     return accounts.length
      ?<AccountMatrixSection accounts={accounts} selectedNode={cfNode} onSelectNode={setCfNode} onOpenDetail={setDetail}/>
      :<div className="empty">当前没有账户记录。</div>;
    }
    const topCards:Card[]=page==='goods'
     ?module.cards.filter(c=>c.key==='settled'||c.key==='unsettled')
     :module.cards;
    const fundOverview=module.fund_overview;
    const transferIndex=plan?.cards.findIndex(card=>card.key==='reserve_transfer')??-1;
    const transferCard=plan?.cards[transferIndex];
    const detailSection=(content:ReactNode)=>plan?(
     <details id="cashflow-plan-details" className="card cashflow-plan-details" ref={planDetails}>
      <summary>资金计划明细</summary>
      <div className="cashflow-plan-detail-filters">
       <div className="shipping-sub-pills" role="group" aria-label="资金计划分类">
        {plan.cards.map((card,i)=>(
         <button key={card.key} type="button" className={'pill '+(card.key===selected?.key?'selected':'')}
          aria-pressed={card.key===selected?.key} onClick={()=>{setActive(i);setSearch('');}}>{card.label}</button>
        ))}
       </div>
       {selected&&selected.key!=='reserve_transfer'&&<PlanCardAmounts card={selected}/>}
      </div>
      {content}
     </details>
    ):content;
    return <>
    {page!=='cashflow'&&(
    <div className={(page==='business'?'module-cards restored-overview-cards':page==='income'?'module-cards income-top-cards income-metric-cards':page==='goods'?'module-cards income-top-cards':'module-cards')+(topCards.length===4?' four-cols':topCards.length===2?' two-cols':'')} role="group" aria-label={def.title+'分类'}>
     {topCards.map((c,i)=>{
      if(page==='income'||page==='goods'){
       const isUnsettled=c.key.startsWith('unsettled');
       const Icon=c.key.endsWith('_receipts')?Wallet:page==='goods'&&isUnsettled?ChartNoAxesCombined:Package;
       return (
        <div key={c.key||c.label} className="card module-card static-card">
         <div>
          <span>{page==='income'?c.label:`${c.label} · 商品成本`}</span>
          <span className={'stat-icon '+(isUnsettled?'green':'amber')}><Icon size={20}/></span>
         </div>
         <strong className={Number(c.amount)<0?'negative':''}>{fmt(c.amount)}</strong>
         {Boolean(meta)&&<MomBadge mom={c} showPrev={false} isMoney={true} hasPeriod={true}/>}
         <small>{c.count} 条记录 · {c.hint}</small>
        </div>
       );
      }
      const Icon=icons[i%icons.length];
      const overviewTargets=['goods','income','profit'];
      const isSelected=page!=='business'&&(isRefundCost?c.key===refundCardKey:active===i);
      return (
       <button
        key={c.label}
        aria-pressed={page==='business'?undefined:isSelected}
        className={'card module-card '+(isSelected?'selected':'')}
        onClick={()=>{
         if(page==='business'){location.hash=overviewTargets[i]||'income';}
         else if(isRefundCost){
          if(c.key==='all'||c.key==='no_return'||c.key==='return_refund'){
           const kind=c.key;
           setRefundFilter(filter=>({...filter,kind}));
          }
         }else{setActive(i);setShippingSub('all');}
        }}
       >
        <div>
         <span>{c.label}</span>
         <span className={'stat-icon '+['amber','blue','green'][i%3]}><Icon size={20}/></span>
        </div>
        <strong className={Number(c.amount)<0?'negative':''}>{fmt(c.amount)}</strong>
        {(page==='business'||Boolean(meta))&&(
         <MomBadge mom={c} showPrev={page==='business'} isMoney={true} hasPeriod={Boolean(meta)}/>
        )}
        {page==='refund_cost'&&(()=>{
         const allRc=module.rows||[];
         if(c.key==='all'){
          const nr=allRc.filter(r=>r.category==='no_return');
          const rt=allRc.filter(r=>r.category==='return_refund');
          return <div className="goods-refund-inline-split"><span><em>仅退款/部分 ({nr.length})</em><b>{fmt(nr.reduce((a,r)=>a+Number(r.amount||0),0))}</b></span><span><em>退货退款 ({rt.length})</em><b>{fmt(rt.reduce((a,r)=>a+Number(r.amount||0),0))}</b></span></div>;
         }
         if(c.key==='no_return'){
          const ro=allRc.filter(r=>r.refund_type==='refund_only');
          const pr=allRc.filter(r=>r.refund_type==='partial_refund');
          return <div className="goods-refund-inline-split"><span><em>仅退款 ({ro.length}笔)</em><b>{fmt(ro.reduce((a,r)=>a+Number(r.amount||0),0))}</b></span><span><em>部分退款 ({pr.length}笔)</em><b>{fmt(pr.reduce((a,r)=>a+Number(r.amount||0),0))}</b></span></div>;
         }
         const rt=allRc.filter(r=>r.category==='return_refund');
         return <div className="goods-refund-inline-split"><span><em>扣除商家付费</em><b>{fmt(rt.reduce((a,r)=>a+Number(r.merchant_deduct||0),0))}</b></span><span><em>退货运费</em><b>{fmt(rt.reduce((a,r)=>a+Number(r.return_fee||0),0))}</b></span></div>;
        })()}
        <small>{c.count} 条记录 · {c.hint}</small>
        <span className="card-action">{isSelected?'当前列表':'查看明细'} <ChevronRight size={14}/></span>
       </button>
      );
     })}
    </div>
    )}

    {isRefundCost&&(
     <RefundCostMatrix records={module.rows} filter={refundFilter} onFilter={setRefundFilter} formatMoney={fmt}/>
    )}

    {isReturnShipping&&module.return_shipping_breakdown&&(
     <div className="refund-subtype-section shipping-subtype-section">
      <div className="refund-subtype-header">
       <strong>退货物流费用细分选项</strong>
       <span>全部 · 退货退款 · 部分退款（点击下方选项可筛选对应退货物流费用明细）</span>
      </div>
      <div className="module-cards shipping-subtype-cards" role="group" aria-label="退货物流费用退款类型选项">
       <button
        type="button"
        aria-pressed={shippingSub==='all'}
        className={'card shipping-sub-card '+(shippingSub==='all'?'selected':'')}
        onClick={()=>setShippingSub('all')}
       >
        <div className="shipping-sub-top">
         <span>退货物流费用 · 全部</span>
         <span className="badge green">{selected.count} 笔</span>
        </div>
        <strong>{fmt(selected.amount)}</strong>
        {Boolean(meta)&&<MomBadge mom={selected} showPrev={false} isMoney={true} hasPeriod={true}/>}
        <small>汇总退货退款与部分退款产生的全部退货物流费用</small>
        <span className="card-action">{shippingSub==='all'?'当前筛选':'查看全部'} <ChevronRight size={14}/></span>
       </button>
       {module.return_shipping_breakdown.map((sb,i)=>(
        <button
         type="button"
         key={sb.key}
         aria-pressed={shippingSub===sb.key}
         className={'card shipping-sub-card '+(shippingSub===sb.key?'selected':'')}
         onClick={()=>setShippingSub(sb.key)}
        >
         <div className="shipping-sub-top">
          <span>退货物流费用 · {sb.label}</span>
          <span className={'badge '+(i===0?'blue':'amber')}>{sb.count} 笔</span>
         </div>
         <strong>{fmt(sb.amount)}</strong>
         {Boolean(meta)&&<MomBadge mom={sb} showPrev={false} isMoney={true} hasPeriod={true}/>}
         <small>{sb.hint}</small>
         <span className="card-action">{shippingSub===sb.key?'当前筛选':'筛选'+sb.label} <ChevronRight size={14}/></span>
        </button>
       ))}
      </div>
     </div>
    )}

    {page==='cashflow'&&fundOverview&&(
      <div className="fund-overview" role="group" aria-label="企业现金流概览">
       {(['balance','receivable','payable'] as const).map(k=>{
        const g=fundOverview[k];
        const sym:Record<string,string>={CNY:'¥',USD:'$',BRL:'R$',GBP:'£',EUR:'€'};
        return (
         <div key={k} className={'card fund-card fund-'+k}>
          <span>{g.label}<em>折合人民币</em></span>
          <strong>{fmt(g.total_cny)}</strong>
          <ul>
           {g.items.map(it=>(
            <li key={it.currency}>
             <b>{it.currency}</b>
             <span>{sym[it.currency]||''}{fmt(it.orig).replace('¥','')}</span>
             {it.currency!=='CNY'&&<small>≈ {fmt(it.cny)}</small>}
            </li>
           ))}
          </ul>
         </div>
        );
       })}
      </div>
    )}

    {def.note&&<div className="method-note">{hasExpenses?'手动上传费用台账，以填写的费用金额汇总；不自动分摊至订单或重复扣减利润。':def.note}{page==='income'&&<> 按 SKU 系数估算请查看<a href="#receipt_forecast">预计回款收入</a>；退款明细请查看退款成本。</>}{page==='profit'&&<strong> 当前公司成本：{fmt(module.enterprise_cost)}。</strong>}</div>}

    {page==='cashflow_ledger'&&(
     <CashflowTrajectoryCard graph={module.flow_graph} selectedNode={cfNode} onSelectNode={setCfNode}/>
    )}

    {plan&&(
     <section className="cashflow-planning" aria-labelledby="cashflow-planning-heading">
      <h2 id="cashflow-planning-heading">资金计划与预警</h2>
      {transferCard&&(
       <section className="card cf-section-card cashflow-transfer-card" aria-labelledby="cashflow-transfer-heading">
        <div className="cf-head">
         <h3 id="cashflow-transfer-heading">{transferCard.label}</h3>
         {transferCard.count>0&&<button type="button" className="pill" aria-controls="cashflow-plan-details" onClick={()=>{
          const details=planDetails.current;
          if(!details)return;
          setActive(transferIndex);
          setSearch('');
          details.open=true;
          details.querySelector('summary')?.focus({preventScroll:true});
          details.scrollIntoView({block:'start'});
         }}>查看调拨明细 <ChevronRight size={15} aria-hidden="true"/></button>}
        </div>
        <PlanCardAmounts card={transferCard}/>
       </section>
      )}
      <CashflowRunwaySection runway={plan.runway} alerts={plan.account_alerts}/>
      <p className="cashflow-plan-note">{definitions.cashflow_plan.note}</p>
     </section>
    )}

    {page==='business'&&<>
     <section className="card overview-sku">
      <div className="card-heading"><h3>经营关注</h3></div>
      <div className="insight-list">
       <div>
        <span>退款金额</span>
        <div className="insight-val">
         <strong>{fmt(module.refund)}</strong>
         {meta&&module.insights_mom?.refund&&<MomBadge mom={module.insights_mom.refund} isMoney={true} hasPeriod={true}/>}
        </div>
        <small>已从店铺收入扣减</small>
       </div>
       <div>
        <span>退款成本</span>
        <div className="insight-val">
         <strong>{fmt(module.refund_cost)}</strong>
         {meta&&module.insights_mom?.refund_cost&&<MomBadge mom={module.insights_mom.refund_cost} isMoney={true} hasPeriod={true}/>}
        </div>
        <small>仅退款/部分退款扣款 + 退货退款扣款及运费 · <button type="button" className="text-button" style={{padding:0,minHeight:0,fontSize:'11px'}} onClick={()=>{location.hash='refund_cost'}}>查看退款成本明细</button></small>
       </div>
       <div>
        <span>企业经营费用</span>
        <div className="insight-val">
         <strong>{fmt(module.enterprise_cost)}</strong>
         {meta&&module.insights_mom?.enterprise_cost&&<MomBadge mom={module.insights_mom.enterprise_cost} isMoney={true} hasPeriod={true}/>}
        </div>
        <small>不含订单直接成本；可在公司成本模块查看</small>
       </div>
       <div>
        <span>未结算订单</span>
        <div className="insight-val">
         <strong>{module.unsettled} 笔</strong>
         {meta&&module.insights_mom?.unsettled&&<MomBadge mom={module.insights_mom.unsettled} isMoney={false} hasPeriod={true}/>}
        </div>
        <small>对应利润仍为预估值</small>
       </div>
       <div>
        <span>亏损订单</span>
        <div className="insight-val">
         <strong>{module.loss_orders} 笔</strong>
         {meta&&module.insights_mom?.loss_orders&&<MomBadge mom={module.insights_mom.loss_orders} isMoney={false} hasPeriod={true}/>}
        </div>
        <small>可在企业利润模块查看拆解</small>
       </div>
      </div>
     </section>

     <section className="card overview-sku">
      <div className="card-heading">
       <div>
        <h3>店铺盈利表现</h3>
        <p>收入、成本与利润按店铺汇总 · 点击店铺可快速筛选该店明细</p>
       </div>
       {store&&<button className="text-button" onClick={()=>setStore('')}>查看全部店铺</button>}
      </div>
      <div className="table-scroll">
       <table>
        <thead>
         <tr>{['店铺','订单数','件数','净收入','店铺成本','退款成本','店铺利润','利润率','企业利润'].map(t=><th key={t}>{t}</th>)}<th>详情</th></tr>
        </thead>
        <tbody>
         {module.stores_perf?.map(r=>(
          <tr
           key={r.store}
           tabIndex={0}
           onClick={()=>setStore(store===r.store?'':r.store)}
           onKeyDown={e=>{if(e.key==='Enter')setStore(store===r.store?'':r.store)}}
          >
           <td><strong>{r.store}</strong>{store===r.store&&<small>当前已筛选</small>}</td>
           <td className="nowrap">{r.orders} 笔</td>
           <td className="nowrap">{r.quantity}</td>
           <td className="nowrap store-metric-cell">
            <span>{fmt(r.income)}</span>
            {meta&&r.income_mom&&<MomBadge mom={r.income_mom} isMoney={true} hasPeriod={true}/>}
           </td>
           <td className="nowrap">{fmt(r.cost)}</td>
           <td className="nowrap store-metric-cell">
            <span>{fmt(r.refund_cost)}</span>
            {meta&&r.refund_cost_mom&&<MomBadge mom={r.refund_cost_mom} isMoney={true} hasPeriod={true}/>}
           </td>
           <td className={'nowrap store-metric-cell '+(Number(r.profit)<0?'negative':'')}>
            <span>{fmt(r.profit)}</span>
            {meta&&r.profit_mom&&<MomBadge mom={r.profit_mom} isMoney={true} hasPeriod={true}/>}
           </td>
           <td className={'nowrap '+(r.margin!==null&&Number(r.margin)<0?'negative':'')}>
            {r.margin===null?'—':`${r.margin}%`}
           </td>
           <td className={'nowrap '+(Number(r.enterprise_profit)<0?'negative':'')}>
            {fmt(r.enterprise_profit)}
           </td>
          <td><RecordDetailsButton record={r} /></td></tr>
         ))}
        </tbody>
       </table>
       {!module.stores_perf?.length&&<div className="empty">当前条件下没有店铺数据</div>}
      </div>
     </section>

     <section className="card overview-sku overview-sku-last">
      <div className="card-heading"><div><h3>SKU 盈利表现</h3><p>收入与订单利润按店铺、SKU 汇总</p></div></div>
      <div className="table-scroll"><table><thead><tr>{['店铺','SKU','商品','件数','净收入','订单利润'].map(t=><th key={t}>{t}</th>)}<th>详情</th></tr></thead><tbody>{module.sku?.map(r=><tr key={String(r.store)+r.sku}><td>{r.store}</td><td>{r.sku}</td><td>{r.product}</td><td>{r.quantity}</td><td>{fmt(r.income)}</td><td className={Number(r.profit)<0?'negative':''}>{fmt(r.profit)}</td><td><RecordDetailsButton record={r} /></td></tr>)}</tbody></table>{!module.sku?.length&&<div className="empty">当前条件下没有 SKU 数据</div>}</div>
     </section>
    </>}

    {(page==='income'||page==='goods')&&(
     <div className="income-sections-stack">
      {(page==='income'?incomeSections:goodsSections).map((sec,idx,arr)=>{
       const secRows=(module.rows||[]).filter(r=>r.category===sec.category&&(!sec.refundTypes||sec.refundTypes.includes(String(r.refund_type))));
       const secTotal=secRows.reduce((acc,r)=>acc+Number(r[sec.totalField]||0),0);
       const secCost=sec.costField?secRows.reduce((acc,r)=>acc+Number(r[sec.costField!]||0),0):undefined;
       const secExtra=sec.extraField?secRows.reduce((acc,r)=>acc+Number(r[sec.extraField!]||0),0):undefined;
       return (
        <IncomeSectionCard
         key={sec.id}
         title={sec.title}
         totalLabel={sec.totalLabel}
         totalAmount={secTotal}
         costLabel={sec.costLabel}
         costAmount={secCost}
         extraLabel={sec.extraLabel}
         extraAmount={secExtra}
         columns={sec.columns}
         items={secRows}
         resetKey={`${page}|${store}|${period}|${start}|${end}`}
         onSelect={setDetail}
         isLast={idx===arr.length-1}
        />
       );
      })}
     </div>
    )}

    {!['business','income','goods'].includes(page)&&(!isCashflow||plan)&&detailSection(
     <section className={isCashflow?'cashflow-plan-table':'card'} id={isRefundCost?'refund-cost-details':undefined} aria-label={isRefundCost?'退款成本明细':undefined}>
      <div className="table-toolbar">
       <div className="shipping-toolbar-left">
        <span className="table-label">
         {page==='profit'
          ?'订单利润明细'
          :isRefundCost
            ?refundDetailLabel+'明细'
            :isReturnShipping&&shippingSub!=='all'
             ?`${selected?.label} · ${shippingSub==='return_refund'?'退货退款':'部分退款'}明细`
             :selected?.label+'明细'}{' '}
         <b>{rows.length}</b>
        </span>
        {isRefundCost&&(
         <div className="shipping-sub-pills" role="group" aria-label="退款时间线阶段筛选">
          {([{key:'all',label:'全部进度'},...REFUND_STAGES] as const).map(({key,label})=>(
           <button
            key={key}
            type="button"
            className={'pill '+(refundFilter.stage===key?'selected':'')}
            aria-pressed={refundFilter.stage===key}
            onClick={()=>setRefundFilter(filter=>({...filter,stage:key}))}
           >
            {label} <b>{key==='all'?refundTypeRows.length:refundTypeRows.filter(row=>row.stage_key===key).length}</b>
           </button>
          ))}
          <span className="income-section-sum cost">扣除商家付费：<strong>{fmt(rows.reduce((a,r)=>a+Number(r.merchant_deduct||0),0))}</strong></span>
          <span className="income-section-sum extra">运费：<strong>{fmt(rows.reduce((a,r)=>a+Number(r.return_fee||0),0))}</strong></span>
          <span className="income-section-sum">合计：<strong>{fmt(rowsTotal)}</strong></span>
         </div>
        )}
        {isReturnShipping&&module.return_shipping_breakdown&&(
         <div className="shipping-sub-pills" role="group" aria-label="退货物流费用明细筛选">
          <button
           type="button"
           className={'pill '+(shippingSub==='all'?'selected':'')}
           onClick={()=>setShippingSub('all')}
          >
           全部 <b>{selected.count}</b>
          </button>
          {module.return_shipping_breakdown.map(sb=>(
           <button
            type="button"
            key={sb.key}
            className={'pill '+(shippingSub===sb.key?'selected':'')}
            onClick={()=>setShippingSub(sb.key)}
           >
            {sb.label} <b>{sb.count}</b>
           </button>
          ))}
          <span className="income-section-sum">当前合计：<strong>{fmt(rowsTotal)}</strong></span>
         </div>
        )}
       </div>
       <div className="search"><Search size={17}/><input aria-label="搜索列表" placeholder="搜索单号、商品、店铺、负责人…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
      </div>
      <div className="table-scroll">
       <table>
        <thead><tr>{tableColumns.map(([k,l])=><th key={k}>{l}</th>)}<th/><th>详情</th></tr></thead>
        <tbody>{rows.slice((index-1)*10,index*10).map(r=><tr key={r.id} tabIndex={0} onClick={()=>setDetail(r)} onKeyDown={e=>{if(e.key==='Enter')setDetail(r)}}>{tableColumns.map(([k])=><td key={k} className={currencyKeys.has(k)||['orig_balance','orig_amount','target_amount','available_balance','reserved_balance'].includes(k)?'nowrap '+(Number(r[k])<0?'negative':''):''}>{k==='id'&&r.application?<a href={'#approvals?payment='+encodeURIComponent(r.id)} onClick={e=>e.stopPropagation()}>{r.purpose}</a>:k==='orig_amount'?fmtPlanAmount(r[k],r.orig_currency):k==='target_amount'?fmtPlanAmount(r[k],r.target_currency):k==='status'?<span className={'badge '+(String(r[k]).includes('待')||String(r[k]).includes('未')||String(r[k]).includes('审批')||String(r[k]).includes('建议')?'amber':String(r[k]).includes('退款')||String(r[k]).includes('锁定')?'gray':String(r[k]).includes('专款')?'blue':'green')}>{r[k]}</span>:k==='currency'&&r[k]?<span className={'badge '+(r[k]!=='CNY'?'blue':'green')}>{CURRENCY_NAMES[String(r[k])]?`${CURRENCY_NAMES[String(r[k])]} · ${r[k]}`:r[k]}</span>:k==='category_label'&&['经营流入','结汇/钱包内转','经营流出'].includes(String(r[k]))?<span className={'badge '+(r[k]==='经营流入'?'green':r[k]==='结汇/钱包内转'?'blue':'amber')}>{r[k]}</span>:['orig_balance','available_balance','reserved_balance'].includes(k)&&r.currency && r[k]!==undefined?fmtOrig(r[k],String(r.currency)):k==='category_label'&&page==='refund_cost'?(
 <div className="table-status-stack">
  <span className={'badge '+(r.category==='return_refund'?'green':'amber')}>{r.category_label}</span>
  <small>细分类型：{r.refund_type_label}（{r.cost_formula}）</small>
 </div>
):k==='stage_label'?(
 <div className="table-stage-cell">
  <div className="table-stage-top">
   <span className={'badge '+(r.stage_key==='initiated'?'amber':r.stage_key==='rejected'?'gray':r.stage_key==='processing'?'blue':'green')}>0{r.stage_step} · {r.stage_label}</span>
   <span className="table-stage-pct">{r.stage_pct}%</span>
  </div>
  <div className="table-stage-bar" aria-label={`进度 ${r.stage_pct}%`}>
   {[1,2,3,4].map(stp=>(
    <span key={stp} className={`table-stage-seg ${stp<=Number(r.stage_step||4)?`active ${r.stage_key||'completed'}`:''}`}/>
   ))}
  </div>
 </div>
):k==='refund_type_label'?(r[k]==='退货退款'?<span className="badge blue">退货退款</span>:r[k]==='部分退款'?<span className="badge amber">部分退款</span>:r[k]==='仅退款'?<span className="badge gray">仅退款</span>:r[k]??'—'):currencyKeys.has(k)?fmt(r[k]):r[k]??'—'}</td>)}<td><ChevronRight size={15}/></td><td><RecordDetailsButton record={r} /></td></tr>)}</tbody>
       </table>
       {!rows.length&&<div className="empty">{isPlanTransfer&&!search?'暂无调拨明细。':'当前条件下没有记录，请调整筛选条件。'}</div>}
      </div>
      <div className="pagination"><span>共 {rows.length} 条{report?.demo?' · 演示数据':''}</span><div><button disabled={index===1} onClick={()=>setIndex(v=>v-1)}>上一页</button>{index} / {Math.max(1,Math.ceil(rows.length/10))}<button disabled={index*10>=rows.length} onClick={()=>setIndex(v=>v+1)}>下一页</button></div></div>
     </section>
    )}
   </>;
   })()}

   {!!linked.length&&<CostRequests title={page==='firstmile'?'物流费用申报明细':'广告费用申报明细'} rows={linked}/>}
   {detail&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setDetail(null)}}><div className="modal detail" role="dialog" aria-modal="true" aria-labelledby="module-detail-title"><div className="modal-head"><div><div className="eyebrow">{detail.source==='报销与付款中心'?'报销与付款中心':'本地台账'}</div><h2 id="module-detail-title">{detail.id}</h2></div><button className="icon-button" aria-label="关闭详情" onClick={()=>setDetail(null)}><X/></button></div><div className="modal-body"><div className="detail-grid">{Object.entries(detail).filter(([k,v])=>!['id','category','fee_type','refund_type','steps','from_id','to_id','node_id','group','account_id','funds_reserved'].includes(k)&&typeof v!=='object').map(([k,v])=><div key={k}><small>{isCashflow&&k==='orig_amount'&&detail.category==='reserve_transfer'?'转出金额':k==='target_amount'?'预计到账金额':k==='target_currency'?'到账币种':labels[k]||k}</small><p>{isCashflow&&k==='orig_amount'?fmtPlanAmount(v,detail.orig_currency):k==='target_amount'?fmtPlanAmount(v,detail.target_currency):currencyKeys.has(k)||k==='refund'?fmt(v):['orig_balance','available_balance','reserved_balance'].includes(k)&&detail.currency?fmtOrig(v,String(detail.currency)):k==='currency'&&CURRENCY_NAMES[String(v)]?`${CURRENCY_NAMES[String(v)]} (${v})`:String(v)}</p></div>)}</div><TraceStepsPanel steps={detail.steps as TraceStep[]|undefined}/></div><div className="modal-footer"><span>{detail.source==='报销与付款中心'?'由付款单自动同步':'演示台账记录'}</span><button onClick={()=>setDetail(null)}>关闭</button></div></div></div>}
  </div>
 );
}
