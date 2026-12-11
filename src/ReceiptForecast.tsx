import RecordDetailsButton from './RecordDetails';
import {useMetricDetails,metricAction} from './MetricDetails';
import {Calculator, Package, Search, Wallet} from 'lucide-react';

type ForecastRow = {
 sku:string;
 product:string;
 settled_count:number;
 settled_sales:string;
 received:string;
 receipt_rate:string|null;
 unsettled_count:number;
 unsettled_sales:string;
 expected_receipt:string|null;
};

export type ReceiptForecastModule = {
 cards:{key:string;label:string;amount:string;count:number;hint:string}[];
 rows:ForecastRow[];
 unestimated_count:number;
 unestimated_sales:string;
};

const currency = new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY'});
const percent = new Intl.NumberFormat('zh-CN',{style:'percent',minimumFractionDigits:2,maximumFractionDigits:2});
const amount = (value:string)=>currency.format(Number(value));

export default function ReceiptForecast({forecast,historyEnd,query,onQueryChange}:{forecast:ReceiptForecastModule;historyEnd?:string;query:string;onQueryChange:(value:string)=>void}){
 const openMetric=useMetricDetails();
 const needle=query.trim().toLowerCase();
 const rows=forecast.rows.filter(row=>[row.sku||'缺少 SKU',row.product].some(value=>value.toLowerCase().includes(needle)));
 return <>
  <div className="module-cards four-cols income-metric-cards receipt-forecast-cards" role="group" aria-label="预计回款概览">
   {forecast.cards.map(card=>{
    const projected=card.key==='projected_receipts';
    const historical=card.key.startsWith('settled_');
    const Icon=projected?Calculator:card.key==='settled_receipts'?Wallet:Package;
    return <div className={'card module-card static-card'+(projected?' receipt-forecast-primary':'')} key={card.key} {...metricAction(()=>openMetric({title:card.label,summary:amount(card.amount),description:card.hint,columns:['SKU','商品',card.label],rows:forecast.rows.filter(r=>historical?r.settled_count>0:r.unsettled_count>0).map(r=>[r.sku,r.product,projected?(r.expected_receipt===null?'待估算':amount(r.expected_receipt)):amount(historical?(card.key==='settled_sales'?r.settled_sales:r.received):r.unsettled_sales)])}),card.label)}>
     <div><span>{card.label}</span><span className={'stat-icon '+(historical?'amber':'green')}><Icon size={20} aria-hidden="true"/></span></div>
     <strong className={Number(card.amount)<0?'negative':''}>{projected&&!card.count?'—':amount(card.amount)}</strong>
     <small>{projected?`${card.count} 笔已估算${forecast.unestimated_count?` · ${forecast.unestimated_count} 笔待估算`:''}`:`${card.count} 笔 · ${card.hint}`}</small>
    </div>;
   })}
  </div>
  <div className="method-note receipt-forecast-note">
   <strong>计算口径：</strong>同一 SKU 的历史已结算回款 ÷ 历史已结算销售额 = 回款系数；期间未结算销售额 × 回款系数 = 预计回款。
   <div>{historyEnd?`历史样本按订单日期取至 ${historyEnd}（含当天）`:'历史样本涵盖全部订单日期'}，限定在所选店铺范围；未结算订单按所选周期统计。汇总为各 SKU 预计回款之和。</div>
   {forecast.unestimated_count>0&&<div className="receipt-forecast-gap"><strong>待估算：</strong>{forecast.unestimated_count} 笔未结算订单缺少 SKU 或有效的已结算销售额，涉及 {amount(forecast.unestimated_sales)}，未计入预计回款。</div>}
  </div>
  <section className="card receipt-forecast-table" aria-labelledby="receipt-forecast-heading">
   <div className="table-toolbar">
    <h2 className="table-label" id="receipt-forecast-heading">SKU 回款测算 <b>{rows.length}</b></h2>
    <div className="search"><Search size={17} aria-hidden="true"/><input type="search" aria-label="搜索 SKU 或商品" placeholder="搜索 SKU 或商品…" value={query} onChange={event=>onQueryChange(event.target.value)}/></div>
   </div>
   <div className="table-scroll" role="region" aria-label="SKU 回款测算表格" tabIndex={0}>
    <table aria-labelledby="receipt-forecast-heading">
     <thead><tr>{['SKU / 商品','历史已结算销售额','历史已结算回款','回款系数','期间未结算销售额','期间预计回款'].map(label=><th scope="col" key={label}>{label}</th>)}<th>详情</th></tr></thead>
     <tbody>{rows.map(row=><tr key={row.sku}>
      <th scope="row"><span className="receipt-forecast-sku">{row.sku||'缺少 SKU'}</span>{row.product&&<small>{row.product}</small>}</th>
      <td>{amount(row.settled_sales)}<small>{row.settled_count} 笔已结算</small></td>
      <td className={Number(row.received)<0?'negative':''}>{amount(row.received)}</td>
      <td>{row.receipt_rate===null?<span className="receipt-forecast-unavailable">暂无系数</span>:<strong className="receipt-forecast-rate">{percent.format(Number(row.receipt_rate))}</strong>}</td>
      <td>{amount(row.unsettled_sales)}<small>{row.unsettled_count} 笔未结算</small></td>
      <td>{row.expected_receipt!==null?<strong className={Number(row.expected_receipt)<0?'negative':'receipt-forecast-amount'}>{amount(row.expected_receipt)}</strong>:<span className="receipt-forecast-unavailable">{row.unsettled_count?'待估算':'无待结算订单'}</span>}</td>
     <td><RecordDetailsButton record={row} /></td></tr>)}</tbody>
    </table>
    {!rows.length&&<div className="empty" role="status">{needle?'没有匹配的 SKU 或商品。':'当前店铺和日期范围内没有可用订单。'}</div>}
   </div>
   <div className="receipt-forecast-table-footer">金额为人民币 ¥；回款系数显示到小数点后两位，计算使用未取整的系数。</div>
  </section>
 </>;
}
