import RecordDetailsButton from './RecordDetails';
import {useEffect,useState} from 'react';
import {Info,Download,RotateCcw,TrendingUp,Coins,Wallet,Percent} from 'lucide-react';
import DateRangeFilter from './DateRangeFilter';
import {useMetricDetails,metricAction} from './MetricDetails';
import {feeCSV} from './shopFeeDetails';
import {matchesSmartRange,tiktokRequest,type SmartReport} from './tiktokReports';

const money=(v:number,currency:string)=>new Intl.NumberFormat('zh-CN',{style:'currency',currency}).format(v);
export default function SmartPromotionPage({refreshToken}:{refreshToken:number}){
 const openMetric=useMetricDetails();
 const [report,setReport]=useState<SmartReport|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState('');
 useEffect(()=>{let active=true;setLoading(true);tiktokRequest().then(d=>{if(active){setReport(d.smart||null);setError('')}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[refreshToken]);
 const available=!!report&&matchesSmartRange(report,start,end),products=available?report.products:[];
 const values=available?[String(report.roi),money(report.gmv,report.currency),money(report.cost,report.currency),report.rate+'%']:['—','—','—','—'];
 const icons=[TrendingUp,Coins,Wallet,Percent];
 const exportRows=()=>{if(!report)return;const rows=products.map(p=>({...p,kind:'smart_promotion',date:report.end,store:'',amount:report.cost.toFixed(2)}));const csv=feeCSV(rows,[['id','商品 ID'],['name','商品'],['category','类目'],['gmv','商品 GMV（'+report.currency+'）'],['orders','订单数'],['newCustomers','新客']]);const a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=`智能营销商品-${report.start}-${report.end}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
 return <div className="commerce sf-page"><h1>智能推广费用</h1>
  <div className="card commerce-filters sf-filters"><DateRangeFilter start={start} end={end} referenceDate={report?.end} onChange={r=>{setStart(r.start);setEnd(r.end)}}/><label>店铺<select aria-label="费用店铺筛选"><option>全部店铺</option></select></label><button onClick={()=>{setStart('');setEnd('')}}><RotateCcw size={18}/>重置</button></div>

  <div className="sf-notice"><Info size={22}/><span>{report?`${report.source} · ${report.currency} · ${report.start} 至 ${report.end}`:'等待读取 TikTok Seller 智能营销数据'}</span></div>
  {error&&<div className="error" role="alert">{error}</div>}
  {loading?<p className="card empty">正在读取智能营销数据…</p>:<>
   <div className="sf-cards sf-smart-cards">{['投资回报率','智能营销 GMV','商家推广成本','费率'].map((label,i)=>{const Icon=icons[i];return <section className="card sf-stat" key={label} {...metricAction(()=>openMetric({title:label,summary:values[i],description:'此指标直接使用 TikTok 关键指标原值。平台未提供该指标的逐笔分摊，商品 GMV 不代替关键指标。',columns:['项目','内容'],rows:[['数据状态',available?'已读取':'当前日期范围未读取'],['统计期间',report?report.start+' 至 '+report.end:'—'],['数据来源',report?.source||'TikTok Seller'],['平台更新时间',report?.updatedText||'—'],['同期商品数',products.length]]}),label)}><div><span>{label}</span><Icon size={27}/></div><strong data-testid={`fee-stat-${i}`}>{values[i]}</strong></section>})}</div>
   {!available&&<p role="status" className="sf-method">{report?'此日期范围尚未读取。请在 Seller 中选择相同日期后，进入“TikTok 账号连接”模块点击“获取最新数据”；“全部”展示最近一次读取的完整期间，不代表全部历史。':'请进入独立的“TikTok 账号连接”模块，完成登录后点击“获取最新数据”。'}</p>}
   <section className="card sf-details"><div className="sf-table-heading"><h2>智能营销商品明细</h2><button disabled={!products.length} onClick={exportRows}><Download size={18}/>导出明细</button></div><div className="table-scroll"><table><thead><tr>{['商品','类目','GMV','订单数','新客'].map(h=><th key={h}>{h}</th>)}<th>详情</th></tr></thead><tbody>{products.map(p=><tr key={p.id}><td>{p.name}<br/><small>ID: {p.id}</small></td><td>{p.category}</td><td>{money(p.gmv,report!.currency)}</td><td>{p.orders}</td><td>{p.newCustomers}</td><td><RecordDetailsButton record={p} /></td></tr>)}</tbody></table></div>{!products.length&&<p className="empty">当前范围暂无已读取的商品明细。</p>}<div className="pagination"><span>共 {products.length} 条商品明细</span></div></section>
   <p className="sf-method">四个关键指标与商品明细分别保留后台原值；商品 GMV 不等于商家推广成本，不用商品 GMV 推算推广费用。当前为已登录浏览器读取，不是官方 API 自动同步。{report&&<><br/>{report.updatedText}；本地读取时间：{new Date(report.capturedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}（北京时间）。<br/>查看其他期间时，需要重新读取该期间的完整数据；历史快照保留在本机备份中。</>}</p>
  </>}
 </div>;
}
