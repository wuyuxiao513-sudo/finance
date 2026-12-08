import {useEffect,useMemo,useState} from 'react';
import {Info,Download,Coins,CircleCheck,Clock,Wallet,Layers,CalendarDays,ArrowRightSquare,Undo2,RotateCcw} from 'lucide-react';
import DateRangeFilter from './DateRangeFilter';
import {feePages,feeSummary,validateFees,feeCell,feeCSV,type FeeRow} from './shopFeeDetails';
import './commerce.css';
import './shop-fee-page.css';
const money=(n:number)=>new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY'}).format(n);
export default function ShopFeePage({page,refreshToken}:{page:string;refreshToken:number}){
 const [rows,setRows]=useState<FeeRow[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[store,setStore]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState('');
 const [current,setCurrent]=useState(1),[notice,setNotice]=useState('');
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');fetch('./demo/shop-fee-details.json',{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('费用明细读取失败，请刷新重试');return r.json()}).then(d=>setRows(validateFees(d))).catch(e=>{if(e.name!=='AbortError')setError(e.message)}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return()=>controller.abort()},[refreshToken]);
 useEffect(()=>{setCurrent(1);setNotice('')},[page,store,start,end]);
 const meta=feePages[page],result=useMemo(()=>feeSummary(rows,page,store,start,end),[rows,page,store,start,end]);
 const icons=page==='affiliate'?[Coins,CircleCheck,Clock]:page==='smart_promotion'?[Wallet,Layers,CalendarDays]:[Layers,ArrowRightSquare,Undo2];
 const pages=Math.max(1,Math.ceil(result.rows.length/15)),index=Math.min(current,pages),visible=result.rows.slice((index-1)*15,index*15);
 const exportRows=()=>{const blob=new Blob([feeCSV(result.rows,meta.columns)],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=meta.title+'-'+(store||'全部店铺')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setNotice(`已导出当前筛选的全部 ${result.rows.length} 条明细。`)};
 return <div className="commerce sf-page"><h1>{meta.title}</h1><div className="card commerce-filters sf-filters"><DateRangeFilter start={start} end={end} referenceDate={rows.map(r=>r.date).sort().at(-1)} onChange={r=>{setStart(r.start);setEnd(r.end)}}/><label>店铺<select aria-label="费用店铺筛选" value={store} onChange={e=>setStore(e.target.value)}><option value="">全部店铺</option>{[...new Set(rows.map(r=>r.store))].sort().map(s=><option key={s}>{s}</option>)}</select></label><button onClick={()=>{setStart('');setEnd('');setStore('')}}><RotateCcw size={18}/>重置</button></div>
 <div className="sf-notice"><Info size={22}/><span>示例数据 · {meta.note}</span></div>{error&&<div className="error" role="alert">{error}</div>}{loading?<p className="card empty">正在读取费用明细…</p>:!error&&<><div className="sf-cards">{meta.labels.map((label,i)=>{const Icon=icons[i];return <section className="card sf-stat" key={label}><div><span>{label}</span><Icon size={27}/></div><strong data-testid={`fee-stat-${i}`}>{page==='smart_promotion'&&i===1?result.values[i]:money(result.values[i])}</strong></section>})}</div>
 <section className="card sf-details"><div className="sf-table-heading"><h2>{meta.title}明细</h2><button disabled={!result.rows.length} onClick={exportRows}><Download size={18}/>导出明细</button></div>{notice&&<p role="status">{notice}</p>}<div className="table-scroll"><table><thead><tr>{meta.columns.map(([key,label])=><th key={key}>{label}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.id}>{meta.columns.map(([key])=><td key={key}>{key==='amount'?money(Number(r.amount)):key==='status'?<span className={'sf-status '+r.status}>{feeCell(r,key)}</span>:feeCell(r,key)||'—'}</td>)}</tr>)}</tbody></table></div>{!visible.length&&<p className="empty">当前日期和店铺范围暂无费用记录。</p>}<div className="pagination"><span>共 {result.rows.length} 条 · 第 {index} / {pages} 页</span><div><button disabled={index===1} onClick={()=>setCurrent(index-1)}>上一页</button><button disabled={index===pages} onClick={()=>setCurrent(index+1)}>下一页</button></div></div></section>
 <p className="sf-method">{page==='affiliate'?'已结算佣金按结算日期筛选；待结算佣金暂无结算日，按订单日期筛选。':page==='smart_promotion'?`推广计划按店铺和计划编号去重；日均费用按所选自然日计算（当前 ${result.days} 天），全部日期按最早至最晚费用日期计算。`:'按操作日期筛选；出库与退货处理为现有 FBT 费用的拆分，不额外重复计入店铺成本。'} 所有金额均为人民币示例数据，达人、推广计划和操作单为虚构。</p></>}
 </div>;
}
