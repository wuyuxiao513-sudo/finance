import {useEffect,useState} from 'react';
import {LogIn,RefreshCw} from 'lucide-react';
import {tiktokRequest,tiktokUserMessage} from './tiktokReports';
import './commerce.css';
import './shop-fee-page.css';

type SyncResult={ok:boolean;missing?:number;shop?:string;coverage?:string;settled?:number;unsettled?:number;error?:string;count?:number;orders?:number;pages?:number;start?:string;end?:string;expectedCount?:number;exportRange?:string[];platformUpdatedAt?:string;currency?:string;totals?:{total:string;settled:string;pending:string};statusCounts?:{settled:number;pending:number;ineligible:number}};
type SyncJob={id:string;status:'idle'|'running'|'completed'|'partial'|'failed';message:string;startedAt?:string;updatedAt?:string;finishedAt?:string;results:Record<string,SyncResult>};
type Connection={ready:boolean;browserOpen:boolean;message:string;job:SyncJob;storage?:{connected:boolean}};

export default function TikTokConnection({refreshToken}:{refreshToken:number}){
 const [connection,setConnection]=useState<Connection|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[opening,setOpening]=useState(false),[starting,setStarting]=useState(false);
 useEffect(()=>{
  let active=true,timer:ReturnType<typeof setTimeout>;
  const poll=async()=>{
   let delay=4000;
   try{const data=await tiktokRequest('connection') as Connection;if(!active)return;setConnection(data);setError('');if(data.job.status==='running')delay=1500}
   catch(e){if(active)setError(tiktokUserMessage((e as Error).message))}
   finally{if(active)timer=setTimeout(poll,delay)}
  };
  void poll();return()=>{active=false;clearTimeout(timer)};
 },[refreshToken]);
 const running=starting||connection?.job.status==='running';
 const login=async()=>{setOpening(true);setError('');setNotice('');try{const result=await tiktokRequest('login',{});setNotice(result.message);setConnection(await tiktokRequest('connection'))}catch(e){setError((e as Error).message)}finally{setOpening(false)}};
 const sync=async()=>{setStarting(true);setError('');setNotice('');try{const job=await tiktokRequest('sync',{});setConnection(old=>old?{...old,job}:null)}catch(e){setError((e as Error).message)}finally{setStarting(false)}};
 const job=connection?.job;
 return <div className="commerce sf-page"><h1>TikTok Seller 账号连接</h1>
  <section className="card tt-connection" aria-label="TikTok 账号连接">
   <div className="tt-connection-actions"><div><strong>账号状态</strong><p>{connection?.message||'正在检查连接状态…'}</p></div><button onClick={login} disabled={opening||!!running}><LogIn size={18}/>{opening?'正在打开…':'登录 TikTok Seller'}</button><button onClick={sync} disabled={opening||!!running||!connection?.ready||!connection?.storage?.connected}><RefreshCw size={18}/>{running?'正在获取数据…':'获取最新数据'}</button></div>
   <p className="sf-method">① 点击登录，在 TikTok 官方窗口完成账号登录和店铺选择。② 在 Seller 选择需要的报表日期，清空商品搜索和订单筛选。③ 回到这里点击获取，自动下载全部订单、结算单和未结算报表，并逐页读取智能营销商品与全部商品的预计运费。获取期间请保持窗口打开，不要切换店铺或日期。</p>
   {connection?.storage&&!connection.storage.connected&&<p className="error" role="alert">数据服务暂不可用，请稍后重试。</p>}
   {notice&&<p role="status">{notice}</p>}{error&&<p className="error" role="alert">{error}</p>}
   {job?.id&&<div role="status" aria-live="polite"><p>{tiktokUserMessage(job.message)}{job.status==='running'&&job.startedAt&&`（本次已运行 ${Math.floor((Date.now()-Date.parse(job.startedAt))/1000)} 秒）`}{job.finishedAt&&` 最近一次完成：${new Date(job.finishedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}（北京时间）`}</p>{Object.entries(job.results).map(([key,result])=><div key={key} className="sf-method"><strong>{key==='fbt'?'FBT / 商品预计运费':key==='smart'?'智能营销':key==='orders'?'订单收入、商品成本、物流费用、平台佣金、联盟佣金':'历史联盟订单报表'}：{result.ok?'已更新并核对':tiktokUserMessage(result.error||'获取失败，请重试。')}</strong>{result.ok&&<><br/>{key==='fbt'?`${result.count} / ${result.expectedCount} 件商品已核对；${result.missing||0} 件平台未提供预计运费 · ${result.shop||''}`:key==='orders'?`${result.orders} 个订单 / ${result.count} 条商品记录；结算单 ${result.settled} 条，未结算 ${result.unsettled} 条`:key==='smart'?`${result.count} 个商品，共 ${result.pages} 页`:`${result.count} 条明细 / ${result.orders} 个订单；导出预期 ${result.expectedCount} 条`}{result.start&&` · ${result.start} 至 ${result.end}`}{result.totals&&<><br/>佣金合计 {result.totals.total} {result.currency}（已结算 {result.totals.settled} + 待结算 {result.totals.pending}）</>}{result.statusCounts&&<><br/>已结算 {result.statusCounts.settled} 条 · 待结算 {result.statusCounts.pending} 条 · 不符合条件 {result.statusCounts.ineligible} 条（保留明细，不计佣金）</>}{!!result.exportRange?.length&&<><br/>平台导出范围：{result.exportRange.join(' 至 ')}</>}{result.coverage&&<><br/>{result.coverage}</>}{result.platformUpdatedAt&&<><br/>{result.platformUpdatedAt}</>}</>}</div>)}</div>}
   <p className="sf-method">此入口更新订单收入、商品成本、物流费用、平台佣金、联盟佣金和智能推广费用。财务结算单与未结算表同时应用于商品成本、物流费用、平台佣金和联盟佣金，成功保存后自动刷新对应页面。全部订单覆盖平台默认过去 12 个月；结算单与未结算表固定导出最近 90 天（含店铺当地今天），每类只提交一次导出。SKU 单位成本不会被覆盖。智能营销按 Seller 选中的日期范围获取，范围之外的历史不属于本次报表。关键指标与商品明细分别保留平台原值；平台显示 0 时不会用商品 GMV 代替。平台统计或结算延迟时，以平台更新时间为准。当前支持本机西班牙站 Seller。</p>
  </section>
  <section className="card sf-details"><h2>数据应用情况</h2><p>财务报表保存成功后，五个订单与费用模块共同读取同一批数据；智能推广费用独立读取智能营销结果。失败的来源保留上次数据。</p><div className="actions">{[['income','订单收入'],['goods','商品成本'],['shipping','物流费用'],['commission','平台佣金'],['affiliate','联盟佣金'],['smart_promotion','智能推广费用'],['fbt','FBT / 商品预计运费']].map(([id,label])=>{const result=job?.results[id==='fbt'?'fbt':id==='smart_promotion'?'smart':'orders'];return <button key={id} onClick={()=>{location.hash=id}}>{label} · {result?.ok?'已应用':result?'更新失败，保留原数据':running?'获取中':'查看数据'}</button>})}</div><p className="sf-method">FBT 为独立模块，读取当前店铺全部商品的预计运费快照；不会修改商品信息，也不会把预计报价计入已发生费用。</p></section>
 </div>;
}
