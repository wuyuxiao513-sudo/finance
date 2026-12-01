import {useState} from 'react';
import {ChevronRight} from 'lucide-react';
import {money, today, type Payment, type PaymentData} from './PaymentCenter';

const states = [
 {value:'已完成', label:'已付款', tone:'paid', description:'已登记付款'},
 {value:'待付款', label:'付款中', tone:'paying', description:'已审批，待出纳付款'},
 {value:'审批中', label:'审批中', tone:'review', description:'等待审批通过'},
] as const;

type OverviewStatus = (typeof states)[number]['value'];
type Period = 'all'|'7'|'30'|'month';
const noStore = '未归属（历史单据）';
const pageSize = 8;
const defaultFilters = {period:'all' as Period, store:'', start:'', end:''};

function periodStart(period:Period, current:string){
 if(period==='all')return '';
 if(period==='month')return current.slice(0,7)+'-01';
 const start=new Date(current+'T00:00:00Z');
 start.setUTCDate(start.getUTCDate()-Number(period)+1);
 return start.toISOString().slice(0,10);
}

function summarize(rows:Payment[]){
 let total=0;
 const currencies=new Map<string,{original:number; cny:number}>();
 for(const row of rows){
  const original=Math.round(Number(row.amount)*100);
  const cny=Math.round(Number(row.cny)*100);
  const previous=currencies.get(row.currency);
  currencies.set(row.currency,{original:(previous?.original??0)+original,cny:(previous?.cny??0)+cny});
  total+=cny;
 }
 return {total, currencies:[...currencies.entries()].sort(([a],[b])=>
  a==='CNY'?-1:b==='CNY'?1:a.localeCompare(b))};
}

export default function PaymentOverview({data}:{data:PaymentData}){
 const [filters,setFilters]=useState(defaultFilters);
 const [selected,setSelected]=useState<OverviewStatus|null>(null);
 const [page,setPage]=useState(1);
 const set=(patch:Partial<typeof defaultFilters>)=>{
  setFilters(previous=>({...previous,...patch}));
  setPage(1);
 };
 const custom=Boolean(filters.start||filters.end);
 const current=today();
 const start=custom?filters.start:periodStart(filters.period,current);
 const end=custom?filters.end:filters.period==='all'?'':current;
 const invalidDates=Boolean(start&&end&&start>end);
 const stateByValue=new Map<string,(typeof states)[number]>(states.map(state=>[state.value,state]));
 const payments=data.payments.map(payment=>({
  payment,
  store:payment.workflow?.store||noStore,
  submitted:(payment.history?.[0]?.time||payment.updated).slice(0,10),
 }));
 const stores=[...new Set([...data.stores,...payments.map(row=>row.store)])];
 const scoped=payments.filter(row=>!invalidDates&&stateByValue.has(row.payment.status)
  &&(!filters.store||row.store===filters.store)
  &&(!start||row.submitted>=start)&&(!end||row.submitted<=end));
 const details=selected?scoped.filter(row=>row.payment.status===selected):scoped;
 const pageCount=Math.max(1,Math.ceil(details.length/pageSize));
 const visiblePage=Math.min(page,pageCount);
 const first=(visiblePage-1)*pageSize;
 const reset=()=>{
  setFilters(defaultFilters);
  setSelected(null);
  setPage(1);
 };
 return <>
  <div className="commerce-filters card payment-overview-filters" aria-label="概览筛选" role="group">
   <label>统计周期<select aria-label="统计周期" value={custom?'custom':filters.period} onChange={event=>
    set({period:event.target.value as Period,start:'',end:''})}>
    <option value="all">全部日期</option>
    <option value="7">近 7 天</option>
    <option value="30">近 30 天</option>
    <option value="month">本月至今</option>
    {custom&&<option value="custom">自定义日期</option>}
   </select></label>
   <label>店铺<select aria-label="店铺" value={filters.store} onChange={event=>set({store:event.target.value})}>
    <option value="">全部店铺</option>
    {stores.map(store=><option key={store}>{store}</option>)}
   </select></label>
   <label>开始日期<input type="date" aria-label="开始日期" value={filters.start||(!custom?start:'')}
    onChange={event=>set({period:'all',start:event.target.value,end})}/></label>
   <label>结束日期<input type="date" aria-label="结束日期" value={filters.end||(!custom?end:'')}
    onChange={event=>set({period:'all',end:event.target.value,start})}/></label>
   <button type="button" onClick={reset}>重置</button>
   <span className="filter-caption">
    {invalidDates?<span className="payment-warning" role="alert">开始日期须早于或等于结束日期。</span>
     :start&&end?`申请日期 ${start} 至 ${end}`:start?`申请日期自 ${start} 起`:end?`申请日期截至 ${end}`:'按申请日期统计 · 全部日期'}
   </span>
  </div>
  <div className="fund-overview payment-overview-cards" role="group" aria-label="付款状态概览">
   {states.map(state=>{
    const rows=scoped.filter(row=>row.payment.status===state.value);
    const {total,currencies}=summarize(rows.map(row=>row.payment));
    const active=selected===state.value;
    return <button type="button" key={state.value} className={'card fund-card payment-overview-card '+state.tone}
     aria-pressed={active} aria-controls="payment-overview-details" onClick={()=>{
      setSelected(active?null:state.value);setPage(1);
     }}>
     <span className="payment-overview-stat-head"><span>{state.label}</span><span>{rows.length} 笔</span></span>
     <strong>{invalidDates?'—':money(total/100)}</strong>
     <span className="payment-overview-stat-caption">折合人民币 · {state.description}</span>
     <span className="payment-overview-currencies">
      {currencies.map(([currency,amounts])=><span className="payment-overview-currency" key={currency}>
       <b>{currency}</b><span>{money(amounts.original/100,currency)}</span>
       {currency!=='CNY'&&<small>≈ {money(amounts.cny/100)}</small>}
      </span>)}
      {!currencies.length&&<span className="payment-overview-stat-caption">{invalidDates?'请调整日期范围':'暂无单据'}</span>}
     </span>
     <span className="payment-overview-card-action">{active?'显示全部状态':'查看明细'} <ChevronRight size={15}/></span>
    </button>;
   })}
  </div>
  <section id="payment-overview-details" className="card payment-overview-details" aria-labelledby="payment-overview-details-title">
   <div className="table-toolbar">
    <h2 id="payment-overview-details-title">付款明细 <small aria-live="polite">
     {selected?stateByValue.get(selected)?.label:'三种状态'} · {details.length} 笔
    </small></h2>
    {selected&&<button type="button" onClick={()=>{setSelected(null);setPage(1)}}>显示全部状态</button>}
   </div>
   {details.length>0?<div className="table-scroll" role="region" aria-label="付款明细表" tabIndex={0}>
    <table>
     <thead><tr>
      <th scope="col">单据 / 用途</th><th scope="col">店铺 / 申请人</th><th scope="col">申请日期</th>
      <th scope="col">原币金额</th><th scope="col">折合人民币</th><th scope="col">状态 / 节点</th>
     </tr></thead>
     <tbody>{details.slice(first,first+pageSize).map(({payment,store,submitted})=>{
      const state=stateByValue.get(payment.status)!;
      return <tr key={payment.id}>
       <td><a className="payment-overview-record" href={'#approvals?payment='+encodeURIComponent(payment.id)}>
        {payment.purpose}<ChevronRight size={14}/>
       </a><small>{payment.type} · {payment.id}</small>
        <small className="payment-overview-mobile-data">{payment.applicant} · {submitted}</small></td>
       <td>{store}<small>{payment.applicant}</small></td>
       <td className="nowrap">{submitted}</td>
       <td className="nowrap">{money(payment.amount,payment.currency)} <small className="payment-overview-code">{payment.currency}</small></td>
       <td className="nowrap">{money(payment.cny)}
        {payment.currency!=='CNY'&&<small className="payment-overview-mobile-data">{money(payment.amount,payment.currency)}</small>}
       </td>
       <td><span className={'badge '+(state.tone==='paid'?'green':state.tone==='paying'?'amber':'blue')}>{state.label}</span>
        {state.tone!=='paid'&&<small>{payment.node}</small>}</td>
      </tr>;
     })}</tbody>
    </table>
   </div>:<p className="empty">{invalidDates?'请调整日期后查看明细。':'当前筛选下暂无付款单据。'}</p>}
   {pageCount>1&&<div className="pagination">
    <span>第 {first+1}–{Math.min(first+pageSize,details.length)} 笔，共 {details.length} 笔</span>
    <div><button type="button" disabled={visiblePage===1} onClick={()=>setPage(visiblePage-1)}>上一页</button>
     <strong>{visiblePage} / {pageCount}</strong>
     <button type="button" disabled={visiblePage===pageCount} onClick={()=>setPage(visiblePage+1)}>下一页</button></div>
   </div>}
  </section>
 </>;
}
