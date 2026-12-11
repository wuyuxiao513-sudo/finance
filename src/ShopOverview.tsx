import RecordDetailsButton from './RecordDetails';
import RefundCostMatrix,{type RefundFilter} from './RefundCostMatrix';
import DateRangeFilter from './DateRangeFilter';
import {useMetricDetails,metricAction} from './MetricDetails';
import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Wallet,RefreshCw,Settings2,Search,X,ArrowLeft,AlertCircle,CheckCircle2,ChevronRight,RotateCcw,Package,Calculator} from 'lucide-react';
import {loadShopDemoReport} from './demoData';
import {calculateShop,DEFAULT_CONFIG,COST_OPTIONS,normalizeConfig,type CostConfig,type Metric} from './shopMetrics';
import './commerce.css';
import './modules.css';
import './shop-overview.css';

type Row=Record<string,any>;
type Column={key:string;label:string;kind?:'money'|'number'|'ratio'};
type Filters={store:string;period:string;start:string;end:string};
let rememberedFilters:Filters={store:'',period:'all',start:'',end:''};
const temporaryConfigs:Record<string,CostConfig>={};
const NAV=[['business','店铺总览'],['income','订单收入'],['receipt_forecast','预计回款收入'],['goods','商品成本'],['shipping','物流费用'],['commission','平台佣金'],['ad_cost','广告成本'],['refund_cost','退款成本'],['affiliate','联盟佣金'],['smart_promotion','智能推广费用'],['fbt','FBT 操作费用']];
const DESCRIPTIONS:Record<string,string>={business:'从用户付款总额、各项店铺成本，到同一口径下的店铺利润。',income:'按已结算与未结算订单，对照用户付款总额和实际、预计回款。',receipt_forecast:'使用当前可用历史已结算订单的回款系数，估算期间未结算订单回款。',goods:'分别核对已结算、未结算订单的商品成本；未结算部分不含退款订单。',shipping:'分别核对已完成与未结算订单的发货运费；退款运费单独列示。',commission:'分别查看已结算、未结算订单的平台费用，达人佣金在店铺费用组成中单列。',ad_cost:'区分广告消耗、已付与待付，不把充值或付款进度重复计为广告成本。',refund_cost:'按退款订单的用户付款总额查看退款规模，并单独核算可配置的退款损失成本。'};
const money=(value:number)=>new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY',minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
const isMetric=(value:unknown):value is Metric=>Boolean(value&&typeof value==='object'&&'known' in value&&'missing' in value);
function MetricValue({metric,kind='money'}:{metric:Metric|undefined;kind?:'money'|'number'}){
 if(!metric)return <span className="so-unavailable">待补录</span>;
 if(metric.value===null&&metric.known===0)return <span className="so-unavailable" title={`缺少：${metric.missing.join('、')}`}>待补齐</span>;
 const value=metric.value===null?metric.known:metric.value;
 return <span className="so-metric-value"><span>{kind==='number'?new Intl.NumberFormat('zh-CN').format(value):money(value)}</span>{metric.value===null&&<small title={`缺少：${metric.missing.join('、')}`}>暂计</small>}</span>;
}
function MetricNote({metric}:{metric:Metric|undefined}){return metric?.missing.length?<span className="so-missing">缺少：{metric.missing.join('、')}</span>:null}
const metricOfRow=(row:Row):Metric=>({value:typeof row.amount==='number'?row.amount:null,known:Number(row.known_amount)||0,missing:Array.isArray(row.missing)?row.missing:[],count:1});
const cloneConfig=(config:CostConfig):CostConfig=>({shop:[...config.shop],noReturn:[...config.noReturn],returned:[...config.returned]});
const configKey=(store:string)=>`yassclean.shop-costs.v1.${encodeURIComponent(store||'all')}`;
function loadConfig(store:string):{config:CostConfig;warning:string}{
 if(temporaryConfigs[store])return {config:cloneConfig(temporaryConfigs[store]),warning:'浏览器未能持久保存成本配置。当前已临时应用，刷新页面后可能丢失；请允许本地存储后重新保存。'};
 try{
  const raw=localStorage.getItem(configKey(store));if(!raw)return {config:cloneConfig(DEFAULT_CONFIG),warning:''};
  const saved=JSON.parse(raw);
  if(saved?.version!==1||!saved.config||typeof saved.config!=='object')throw new Error('invalid');
  for(const group of ['shop','noReturn','returned'] as const){const items=saved.config[group];const allowed=COST_OPTIONS[group].map(item=>item.key);if(!Array.isArray(items)||items.some(item=>typeof item!=='string'||!allowed.includes(item))||new Set(items).size!==items.length)throw new Error('invalid')}
  return {config:normalizeConfig(saved.config),warning:''};
 }catch{return {config:cloneConfig(DEFAULT_CONFIG),warning:'无法读取或校验当前浏览器保存的成本配置，现使用默认配置。可重新配置并保存。'}}
}
const baseColumns:Column[]=[{key:'order_id',label:'订单号'},{key:'store',label:'店铺'},{key:'product',label:'商品 / SKU'},{key:'date',label:'订单日期'},{key:'status',label:'状态'}];
const paymentColumns:Column[]=[{key:'gross',label:'商品销售额',kind:'money'},{key:'customer_shipping',label:'买家另付运费',kind:'money'},{key:'customer_paid',label:'用户付款总额',kind:'money'}];
const columnsFor=(page:string):Column[]=>{
 if(page==='receipt_forecast')return [{key:'store',label:'店铺'},{key:'sku',label:'SKU'},{key:'product',label:'商品'},{key:'historicalGross',label:'历史已结算销售额',kind:'money'},{key:'historicalReceived',label:'历史已结算回款',kind:'money'},{key:'coefficient',label:'回款系数',kind:'ratio'},{key:'unsettledGross',label:'期间未结算销售额',kind:'money'},{key:'expectedReceipt',label:'期间预计回款',kind:'money'}];
 if(page==='ad_cost')return [{key:'id',label:'费用单号'},{key:'store',label:'店铺'},{key:'date',label:'投放日期'},{key:'campaign',label:'推广计划'},{key:'account',label:'广告账户'},{key:'status',label:'付款状态'},{key:'amount',label:'广告消耗',kind:'money'},{key:'paid',label:'已付',kind:'money'},{key:'pending',label:'待付',kind:'money'}];
 if(page==='refund_cost')return [{key:'order_id',label:'关联订单'},{key:'store',label:'店铺'},{key:'product',label:'商品 / SKU'},{key:'date',label:'订单日期'},{key:'refund_type_label',label:'退款类型'},{key:'stage_label',label:'退款阶段'},...paymentColumns,{key:'loss',label:'退款损失成本',kind:'money'}];
 if(page==='business')return [...baseColumns,...paymentColumns,{key:'smart_promotion',label:'智能推广费用',kind:'money'},{key:'fbt',label:'FBT 操作费',kind:'money'},{key:'supplemental_fee_source',label:'补充费用来源'},{key:'calculated_cost',label:'店铺成本',kind:'money'},{key:'calculated_profit',label:'店铺利润',kind:'money'}];
 if(page==='income')return [...baseColumns,...paymentColumns,{key:'calculated_receipt',label:'实际 / 预计回款',kind:'money'}];
 return [...baseColumns,{key:'quantity',label:'数量',kind:'number'},{key:'amount',label:page==='goods'?'商品成本':page==='shipping'?'发货运费':'平台费用',kind:'money'}];
};
function cell(row:Row,column:Column):ReactNode{
 const value=column.key==='amount'?metricOfRow(row):row[column.key];
 if(isMetric(value))return <><MetricValue metric={value} kind={column.kind==='number'?'number':'money'}/><MetricNote metric={value}/></>;
 if(value===undefined||value===null||value==='')return <span className="so-unavailable">—</span>;
 if(column.kind==='ratio')return `${(Number(value)*100).toFixed(2)}%`;
 if(column.kind==='money')return Number.isFinite(Number(value))?money(Number(value)):'待补录';
 if(column.key==='product')return <>{String(value)}{row.sku&&<small>{row.sku}</small>}</>;
 return String(value);
}
function Dialog({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null;const old=document.body.style.overflow;document.body.style.overflow='hidden';ref.current?.querySelector<HTMLElement>('button,input')?.focus();
  const listener=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();onClose()}if(event.key!=='Tab')return;const items=Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')||[]).filter(item=>item.getClientRects().length);if(!items.length)return;const first=items[0],last=items[items.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}};
  addEventListener('keydown',listener);return()=>{removeEventListener('keydown',listener);document.body.style.overflow=old;previous?.focus()};
 },[onClose]);
 return <div className="overlay so-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div ref={ref} className="modal so-modal" role="dialog" aria-modal="true" aria-labelledby="so-dialog-title"><div className="modal-head"><h2 id="so-dialog-title">{title}</h2><button type="button" className="icon-button" aria-label="关闭窗口" onClick={onClose}><X/></button></div>{children}</div></div>;
}

export default function ShopOverview({page,refreshToken}:{page:string;refreshToken:number}){
 const openMetric=useMetricDetails();
 const [report,setReport]=useState<any>(null),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(''),[reload,setReload]=useState(0);
 const [filters,setFiltersState]=useState<Filters>(()=>({...rememberedFilters}));
 const [configRevision,setConfigRevision]=useState(0),[draftConfig,setDraftConfig]=useState<CostConfig>(()=>cloneConfig(DEFAULT_CONFIG)),[saveError,setSaveError]=useState(''),[toast,setToast]=useState('');
 const [dialog,setDialog]=useState<'config'|'detail'|null>(null),[detail,setDetail]=useState<Row|null>(null),[detailColumns,setDetailColumns]=useState<Column[]>([]);
 const [search,setSearch]=useState(''),[category,setCategory]=useState('all'),[refundKind,setRefundKind]=useState('all'),[refundStage,setRefundStage]=useState('all'),[tablePage,setTablePage]=useState(1);
 const tableRef=useRef<HTMLElement>(null),costRef=useRef<HTMLElement>(null);
 const closeDialog=useCallback(()=>{setDialog(null);setSaveError('')},[]);
 const setFilters=(next:Filters)=>{rememberedFilters=next;setFiltersState(next);setTablePage(1)};
 useEffect(()=>{const controller=new AbortController();setLoading(true);setLoadError('');loadShopDemoReport(controller.signal).then(data=>{if(!controller.signal.aborted)setReport(data)}).catch(err=>{if(!controller.signal.aborted)setLoadError(err instanceof Error?err.message:'读取数据失败')}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[refreshToken,reload]);
 useEffect(()=>{setSearch('');setCategory('all');setRefundKind('all');setRefundStage('all');setTablePage(1);setDialog(null)},[page]);
 useEffect(()=>{if(toast){const timeout=setTimeout(()=>setToast(''),4500);return()=>clearTimeout(timeout)}},[toast]);
 const latest=report?.latest_date||'2026-11-09';
 const range={start:filters.start,end:filters.end};
 const storedConfig=useMemo(()=>loadConfig(filters.store),[filters.store,configRevision]);
 const result=useMemo(()=>report?calculateShop(report,{store:filters.store,...range},storedConfig.config):null,[report,filters.store,range.start,range.end,storedConfig]);
 const module=result?.pages[page];
 const refundMatrixRows=(report?.modules?.refund_cost?.rows||[]).filter((row:Row)=>
  (module?.rows||[]).some((order:Row)=>order.store===row.store&&String(order.order_id||order.id)===String(row.order_id||row.id)));
 const title=NAV.find(([id])=>id===page)?.[1]||'店铺总览';
 const storeNames=(report?.stores||[]).filter((name:string)=>name&&name!=='全部店铺');
 const columns=columnsFor(page);
 const rows=(module?.rows||[]).filter((row:Row)=>{
  if(['goods','shipping','commission'].includes(page)&&!['settled','unsettled'].includes(row.category))return false;
  if(category!=='all'&&!(page==='ad_cost'?(row.category===category||isMetric(row[category])&&row[category].known>0):category==='settled'?['settled','completed'].includes(row.category):row.category===category))return false;
  if(['goods','shipping'].includes(page)&&row.category==='unsettled'&&row.refund_type&&row.refund_type!=='none')return false;
  if(page==='refund_cost'&&refundKind!=='all'&&(refundKind==='no_return'?!['refund_only','partial_refund'].includes(row.refund_type):row.refund_type!==refundKind))return false;
  if(page==='refund_cost'&&refundStage!=='all'&&row.stage_key!==refundStage)return false;
  return !search||[row.order_id,row.id,row.store,row.sku,row.product,row.campaign,row.status].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase());
 });
 const totalPages=Math.max(1,Math.ceil(rows.length/20)),currentPage=Math.min(tablePage,totalPages);
 const openDetail=(row:Row,cols:Column[])=>{setDetail(row);setDetailColumns(cols);setDialog('detail')};
 const openConfig=()=>{setDraftConfig(cloneConfig(storedConfig.config));setSaveError('');setDialog('config')};
 const saveConfig=()=>{const normalized=normalizeConfig(draftConfig);try{localStorage.setItem(configKey(filters.store),JSON.stringify({version:1,config:normalized}));delete temporaryConfigs[filters.store];setToast('成本配置已保存到当前浏览器，并已重新计算。')}catch{temporaryConfigs[filters.store]=normalized;setToast('配置已临时应用；浏览器未能持久保存，请稍后重新保存。')}setConfigRevision(value=>value+1);setDialog(null)};
 const cards=module?.cards||[];
 const primaryCards=page==='business'?['cost','income','profit'].flatMap(key=>cards.filter(card=>card.key===key)):['goods','shipping','commission'].includes(page)?cards.filter(card=>['settled','unsettled'].includes(card.key)):cards;
 const showCard=(card:{key:string;label:string;metric:Metric;hint:string})=>{let selected:Row[]=module?.rows||[];let cols=columns;const key=card.key;
 if(page==='receipt_forecast'){const historical=key.startsWith('settled_');selected=selected.filter(r=>historical?Number(r.historicalCount)>0||r.historicalGross?.count>0:Number(r.unsettledCount)>0||r.unsettledGross?.count>0);cols=columns.filter(c=>['store','sku','product',key==='settled_sales'?'historicalGross':key==='settled_receipts'?'historicalReceived':key==='unsettled_sales'?'unsettledGross':'expectedReceipt'].includes(c.key))}
 else if(['shipping','commission','goods'].includes(page))selected=selected.filter(r=>r.category===key&&(page!=='shipping'||key!=='unsettled'||!r.refund_type||r.refund_type==='none'));
 else if(page==='refund_cost')selected=selected.filter(r=>key==='all'||(key==='no_return'?['refund_only','partial_refund'].includes(r.refund_type):r.refund_type==='return_refund'));
 else if(page==='ad_cost'&&key!=='all')selected=selected.filter(r=>r[key]?.known>0||r.category===key);
 if(page==='business'&&key==='income')selected=selected.filter(r=>['settled','unsettled'].includes(r.category));
 if(page==='business'&&key==='profit'){openMetric({title:card.label,summary:<MetricValue metric={card.metric}/>,description:card.hint,columns:['项目','金额'],rows:cards.map(c=>[c.label,<MetricValue metric={c.metric}/>])});return}
 if(page==='business'&&key==='cost'){openMetric({title:card.label,summary:<MetricValue metric={card.metric}/>,description:card.hint,columns:['成本项目','是否计入','金额'],rows:COST_OPTIONS.shop.map(o=>[o.label,storedConfig.config.shop.includes(o.key)?'计入':'未计入',<MetricValue metric={result?.components[o.key]}/>])});return}
 openMetric({title:card.label,summary:<MetricValue metric={card.metric}/>,description:card.hint,columns:cols.map(c=>c.label),rows:selected.map(row=>cols.map(c=>cell(row,c)))})};
 const showComponent=(key:string,label:string)=>{let selected:Row[]=result?.pages.business.rows||[],field=key;if(key==='ad')selected=result?.pages.ad_cost.rows||[];if(key==='no_return'){selected=result?.pages.refund_cost.rows.filter(r=>['refund_only','partial_refund'].includes(r.refund_type))||[];field='customer_paid'}if(key==='return_shipping')selected=selected.filter(r=>r.refund_type==='return_refund');const cols:Column[]=[{key:'order_id',label:'订单号'},{key:'store',label:'店铺'},{key:'date',label:'日期'},{key:key==='ad'?'campaign':'product',label:key==='ad'?'推广计划':'商品'},{key:key==='ad'?'amount':field,label:'金额',kind:'money'}];openMetric({title:label,summary:<MetricValue metric={result?.components[key]}/>,description:'当前店铺和日期范围的项目明细；未提供的金额显示待补录。',columns:cols.map(c=>c.label),rows:selected.map(row=>cols.map(c=>cell(row,c)))})};
 const summaryColumns:Column[]=[{key:'store',label:'店铺'},{key:'orders',label:'订单数',kind:'number'},{key:'quantity',label:'件数',kind:'number'},{key:'income',label:'店铺收入',kind:'money'},{key:'cost',label:'店铺成本',kind:'money'},{key:'profit',label:'店铺利润',kind:'money'}];
 const skuColumns:Column[]=[{key:'store',label:'店铺'},{key:'sku',label:'SKU'},{key:'product',label:'商品'},{key:'quantity',label:'件数',kind:'number'},{key:'income',label:'店铺收入',kind:'money'},{key:'cost',label:'店铺成本',kind:'money'},{key:'profit',label:'店铺利润',kind:'money'}];
 const summaryTable=(label:string,data:Row[],cols:Column[])=><section className="card so-summary-table" aria-label={label}><div className="so-section-head"><div><h2>{label}</h2><p>与上方选定的成本口径一致；无分摊依据的费用不会擅自分摊。</p></div></div><div className="table-scroll"><table><thead><tr>{cols.map(col=><th key={col.key} scope="col">{col.label}</th>)}<th scope="col">明细</th><th>详情</th></tr></thead><tbody>{data.map((row,index)=><tr key={`${row.store}-${row.sku||index}`} onClick={()=>openDetail(row,cols)}>{cols.map(col=><td key={col.key}>{cell(row,col)}</td>)}<td><button className="so-detail-button" type="button" aria-label={`查看${row.store}${row.sku||''}表现明细`} onClick={e=>{e.stopPropagation();openDetail(row,cols)}}>查看<ChevronRight size={13}/></button></td><td><RecordDetailsButton record={row} /></td></tr>)}</tbody></table>{!data.length&&<div className="so-empty">当前筛选范围内暂无数据。</div>}</div></section>;
 return <div className="commerce finance-modules shop-overview">
  <div className="notice"><Wallet size={17}/><strong>示例台账</strong><span>按原始订单和费用明细重新计算；未提供的成本会标为暂计。</span></div>
  <nav className="subpage-bar" aria-label="店铺总览二级界面切换"><span className="subpage-caption">店铺总览 · 二级界面切换</span><div className="subpage-tabs">{NAV.map(([id,label])=><button key={id} type="button" aria-current={page===id?'page':undefined} className={`subpage-tab ${page===id?'active':''} ${id==='business'?'parent-tab':''}`} onClick={()=>{location.hash=id}}>{label}{id!=='business'&&<small>二级</small>}</button>)}</div></nav>
  <section className="hero"><div><div className="eyebrow">FINANCE / {page==='business'?'店铺总览':`店铺总览 / ${title}`}</div><h1>{title}</h1><p>{DESCRIPTIONS[page]}</p></div><div className="actions">{page!=='business'&&<button type="button" onClick={()=>{location.hash='business'}}><ArrowLeft size={16}/>返回店铺总览</button>}{['business','refund_cost'].includes(page)&&<button type="button" data-testid="shop-config-open" onClick={openConfig}><Settings2 size={16}/>配置成本口径</button>}<button type="button" disabled={loading} onClick={()=>setReload(value=>value+1)}><RefreshCw size={16}/>{loading?'读取中…':'刷新数据'}</button></div></section>
  <div className="commerce-filters card so-filters"><DateRangeFilter start={range.start} end={range.end} referenceDate={latest} onChange={range=>setFilters({...filters,...range})}/><label>店铺<select aria-label="店铺筛选" value={filters.store} onChange={e=>setFilters({...filters,store:e.target.value})}><option value="">全部店铺</option>{storeNames.map((name:string)=><option key={name}>{name}</option>)}</select></label><button type="button" className="so-reset" onClick={()=>setFilters({store:'',period:'all',start:'',end:''})}><RotateCcw size={15}/>重置</button><div className="filter-caption">当前已应用：{range.start||range.end?`${range.start||'最早日期'} 至 ${range.end||'最新日期'}`:'全部日期'} · 示例基准日 {latest}</div></div>
  {storedConfig.warning&&<div className="so-warning" role="status"><AlertCircle size={17}/>{storedConfig.warning}</div>}
  {loadError&&<div className="error" role="alert">{loadError}<button type="button" onClick={()=>setReload(value=>value+1)}>重新加载</button></div>}
  {!report&&loading?<div className="card so-empty">正在读取完整的可用历史订单…</div>:result&&module?<>
   <div className="so-calculation-note"><strong>用户付款总额 = 商品销售额 + 买家另付运费</strong><span>本页面“订单销售额”按用户付款总额统计。店铺收入汇总已结算和未结算订单；不与回款金额混用。</span></div>
   {page==='receipt_forecast'&&<div className="so-warning"><AlertCircle size={18}/><span>历史系数使用当前提供的全部已结算历史订单，不随日期区间改变。当前仅有历史演示订单，接入后需补齐店铺注册以来的完整历史；没有有效历史样本时不推算回款。</span></div>}
   {page==='receipt_forecast'?<>
    <div className="module-cards four-cols income-metric-cards receipt-forecast-cards" role="group" aria-label="预计回款概览">
     {primaryCards.map(card=>{const projected=card.key==='unsettled_receipts';const historical=card.key.startsWith('settled_');const Icon=projected?Calculator:card.key==='settled_receipts'?Wallet:Package;return <article className={'card module-card static-card'+(projected?' receipt-forecast-primary':'')} key={card.key} data-testid={`shop-card-${card.key}`} {...metricAction(()=>showCard(card),card.label)}>
      <div><span>{card.label}</span><span className={'stat-icon '+(historical?'amber':'green')}><Icon size={20}/></span></div>
      <strong><MetricValue metric={card.metric}/></strong>
      <small>{card.metric.count} 笔 · {projected?'预计回款':card.key==='settled_sales'?'含买家另付运费':card.key==='settled_receipts'?'商家实际回款':'按订单日期统计'}</small><MetricNote metric={card.metric}/>
     </article>})}
    </div>
    <div className="method-note receipt-forecast-note"><strong>计算口径：</strong>所选店铺历史已结算回款 ÷ 历史已结算用户付款总额 × 期间未结算用户付款总额 = 预计回款。<div>用户付款总额包含商品销售额与买家另付运费；历史取当前可用的全部已结算订单，未结算订单按所选日期统计。</div></div>
   </>:<div className={`so-metric-grid so-cols-${primaryCards.length}`} aria-label={`${title}汇总指标`}>{primaryCards.map(card=><article className="card so-metric-card" key={card.key} data-testid={`shop-card-${card.key}`} {...metricAction(()=>showCard(card),card.label)}><div><span>{card.label}</span><Wallet size={17}/></div><strong><MetricValue metric={card.metric}/></strong><p>{card.hint}</p><div className="so-card-foot"><span>{card.metric.count} 条记录</span>{page==='business'&&card.key==='cost'&&<button type="button" onClick={()=>costRef.current?.scrollIntoView({behavior:'smooth',block:'start'})}>查看组成</button>}</div><MetricNote metric={card.metric}/></article>)}</div>}

   {page==='business'&&<>
    <section className="card so-cost-components" ref={costRef} aria-label="店铺费用组成"><div className="so-section-head"><div><h2>店铺费用组成</h2><p>当前配置：{filters.store||'全部店铺'} · 仅当前浏览器保存</p></div><button type="button" onClick={openConfig}><Settings2 size={15}/>调整成本项</button></div><div className="so-component-grid">{COST_OPTIONS.shop.map(option=>{const enabled=storedConfig.config.shop.includes(option.key);const metric=result.components[option.key];return <div key={option.key} {...metricAction(()=>showComponent(option.key,option.label),option.label)} className={enabled?'':'excluded'}><span>{option.label}<small>{enabled?'计入店铺成本':'未计入'}</small></span><strong>{enabled?<MetricValue metric={metric}/>:<span className="so-unavailable">未选用</span>}</strong>{enabled&&<MetricNote metric={metric}/>}</div>})}</div><p className="so-formula-note">店铺利润 = 店铺收入 − 已勾选的成本项。广告成本按消耗计入；已付与待付只表示付款状态。智能推广费用与 FBT 操作费为独立人工演示账单，未包含在原广告或物流费用中。</p></section>
    {summaryTable('店铺盈利表现',result.stores,summaryColumns)}{summaryTable('SKU 盈利表现',result.skus,skuColumns)}
   </>}
   {page==='refund_cost'&&<><div className="so-warning"><AlertCircle size={18}/><span>上方三张卡统计退款订单的完整用户付款总额（含买家另付运费），并非实际退款扣款。下方“退款损失成本”使用所选成本公式单独核算；四阶段数据包含未完成售后。</span></div><section className="card so-refund-loss"><div className="so-section-head"><div><h2>退款损失成本</h2><p>与退款订单金额分开展示，缺失的费用不会当作零。</p></div><button type="button" onClick={openConfig}><Settings2 size={15}/>配置退款成本</button></div><div className="so-refund-loss-grid">{(['noReturn','returned'] as const).map(group=><div key={group} {...metricAction(()=>openMetric({title:group==='noReturn'?'仅退款 / 部分退款损失成本':'退货退款损失成本',summary:<MetricValue metric={result.refundLoss[group]}/>,description:'按当前勾选的退款损失成本项目计算。',columns:columns.map(c=>c.label),rows:(module.rows||[]).filter(r=>group==='noReturn'?['refund_only','partial_refund'].includes(r.refund_type):r.refund_type==='return_refund').map(r=>columns.map(c=>cell(r,c)))}),'退款损失成本')}><span>{group==='noReturn'?'仅退款 / 部分退款损失成本':'退货退款损失成本'}</span><strong><MetricValue metric={result.refundLoss[group]}/></strong><p>{storedConfig.config[group].length?COST_OPTIONS[group].filter(option=>storedConfig.config[group].includes(option.key)).map(option=>option.label).join(' + '):'未选择成本项'}</p><MetricNote metric={result.refundLoss[group]}/></div>)}</div></section></>}
   {page==='shipping'&&<section className="card so-extra-cost" {...metricAction(()=>showComponent('return_shipping','退货退款运费'),'退货退款运费')}><span>退货退款运费（单独展示）</span><strong><MetricValue metric={result.components.return_shipping}/></strong><p>未并入上方正常发货运费；是否计入店铺成本由配置决定。</p></section>}
   {['goods','shipping','commission'].includes(page)&&<p className="so-page-note">已结算部分按现有已结算订单核算。{page!=='commission'?'未结算部分排除仅退款、部分退款与退货退款订单。':'未结算平台费用按全部未结算订单统计。'}{page==='goods'?'商品成本使用原商品成本，不在这里扣减退货回收。':page==='commission'?'这里只统计平台费用，达人佣金另列。':'这里只统计原发货运费，买家另付运费已计入用户付款总额。'}</p>}
   {page==='refund_cost'&&<RefundCostMatrix records={refundMatrixRows} filter={{kind:refundKind,stage:refundStage} as RefundFilter} onFilter={next=>{setRefundKind(next.kind);setRefundStage(next.stage);setTablePage(1);tableRef.current?.scrollIntoView({behavior:'smooth',block:'start'})}} formatMoney={money}/>}
   <section id={page==='refund_cost'?'refund-cost-details':undefined} className="card so-ledger" ref={tableRef} aria-label={`${title}明细`}><div className="so-section-head"><div><h2>{page==='receipt_forecast'?'SKU 回款测算':`${title}明细`}</h2><p>{rows.length} 条记录 · 点击任意行查看明细</p></div><div className="so-search"><Search size={17}/><input aria-label="搜索明细" placeholder="搜索订单、商品、店铺…" value={search} onChange={e=>{setSearch(e.target.value);setTablePage(1)}}/></div></div><div className="so-ledger-filters">{['business','income','goods','shipping','commission'].includes(page)&&<label>结算状态<select aria-label="明细结算状态" value={category} onChange={e=>{setCategory(e.target.value);setTablePage(1)}}><option value="all">全部状态</option><option value="settled">已结算</option><option value="unsettled">未结算</option></select></label>}{page==='ad_cost'&&<label>付款状态<select aria-label="广告付款状态" value={category} onChange={e=>{setCategory(e.target.value);setTablePage(1)}}><option value="all">全部</option><option value="paid">已付</option><option value="pending">待付</option></select></label>}{page==='refund_cost'&&<><label>退款类型<select aria-label="退款类型" value={refundKind} onChange={e=>{setRefundKind(e.target.value);setTablePage(1)}}>{[['all','全部退款'],['no_return','仅退款 / 部分退款'],['refund_only','仅退款'],['partial_refund','部分退款'],['return_refund','退货退款']].map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label>退款阶段<select aria-label="退款阶段" value={refundStage} onChange={e=>{setRefundStage(e.target.value);setTablePage(1)}}>{[['all','全部阶段'],['initiated','已发起'],['rejected','已拒绝'],['processing','退款中'],['completed','已完成']].map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><span>筛选仅影响下方明细，汇总卡保持整个店铺 / 日期范围。</span></>}</div><div className="table-scroll" tabIndex={0} aria-label="可横向滚动的明细表"><table data-testid="shop-detail-table"><thead><tr>{columns.map(col=><th key={col.key} scope="col">{col.label}</th>)}<th scope="col">操作</th><th>详情</th></tr></thead><tbody>{rows.slice((currentPage-1)*20,currentPage*20).map((row:Row,index:number)=><tr key={`${row.id||row.sku||row.order_id}-${index}`} onClick={()=>openDetail(row,columns)}>{columns.map(col=><td key={col.key}>{cell(row,col)}</td>)}<td><button type="button" className="so-detail-button" aria-label={`查看${row.order_id||row.id||row.sku||index}详情`} onClick={e=>{e.stopPropagation();openDetail(row,columns)}}>查看<ChevronRight size={13}/></button></td><td><RecordDetailsButton record={row} /></td></tr>)}</tbody></table>{!rows.length&&<div className="so-empty">当前筛选条件下没有记录。可调整店铺、日期或搜索条件。</div>}</div><div className="so-pagination"><span>共 {rows.length} 条 · 每页 20 条</span><div><button type="button" disabled={currentPage<=1} onClick={()=>setTablePage(value=>Math.max(1,value-1))}>上一页</button><span>{currentPage} / {totalPages}</span><button type="button" disabled={currentPage>=totalPages} onClick={()=>setTablePage(value=>value+1)}>下一页</button></div></div></section>
  </>:null}
  {dialog==='config'&&<Dialog title="配置成本计算口径" onClose={closeDialog}><div className="modal-body"><div className="so-config-scope"><Settings2 size={19}/><div><strong>适用范围：{filters.store||'全部店铺'}</strong><p>各店铺筛选范围独立保存。只保存在当前浏览器；点击保存后应用，取消不会更改现有口径。</p></div></div>{(['shop','noReturn','returned'] as const).map(group=><fieldset key={group} className="so-config-group"><legend>{group==='shop'?'店铺成本组成':group==='noReturn'?'仅退款 / 部分退款损失成本':'退货退款损失成本'}</legend><div>{COST_OPTIONS[group].map(option=><label key={option.key}><input type="checkbox" data-testid={`config-${group}-${option.key}`} checked={draftConfig[group].includes(option.key)} onChange={e=>setDraftConfig(current=>({...current,[group]:e.target.checked?[...current[group],option.key]:current[group].filter(key=>key!==option.key)}))}/><span>{option.label}{['smart_promotion','fbt','fde'].includes(option.key)&&<small>{option.key==='fde'?'当前示例数据缺少此项，选中后相关结果标为暂计':'已提供独立演示费用，可在店铺总览订单明细中核对'}</small>}</span></label>)}</div></fieldset>)}<p className="so-config-footnote">配置只影响本店铺模块的新口径计算，不会修改订单和费用原始记录。</p>{saveError&&<div className="so-warning" role="alert">{saveError}</div>}</div><div className="modal-footer"><button type="button" onClick={()=>{setDraftConfig(cloneConfig(DEFAULT_CONFIG));setSaveError('')}}><RotateCcw size={15}/>恢复默认</button><div className="actions"><button type="button" onClick={closeDialog}>取消</button><button type="button" className="primary" data-testid="shop-config-save" onClick={saveConfig}>保存并重新计算</button></div></div></Dialog>}
  {dialog==='detail'&&detail&&<Dialog title={page==='receipt_forecast'?'回款测算详情':'明细记录'} onClose={closeDialog}><div className="modal-body"><div className="so-detail-grid">{detailColumns.map(col=><div key={col.key}><small>{col.label}</small><div>{cell(detail,col)}</div></div>)}</div><p className="so-detail-note">所有金额统一为人民币。用户付款总额含商品销售额及买家另付运费；暂计金额仅汇总当前已知费用。</p></div><div className="modal-footer"><span>当前店铺与日期筛选下的计算结果</span><button type="button" onClick={closeDialog}>关闭</button></div></Dialog>}
  {toast&&<div className="toast" role="status"><CheckCircle2 size={18}/>{toast}</div>}
 </div>;
}
