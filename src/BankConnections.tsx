import RecordDetailsButton from './RecordDetails';
import {useMetricDetails,metricAction} from './MetricDetails';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {Landmark,Globe,PlugZap,ShieldCheck,RefreshCw,Plus,X,ExternalLink,Wallet,Search,Unplug,Clock,AlertCircle,CheckCircle2,BookOpen} from 'lucide-react';
import BankConnectionGuide,{ConnectionFieldGuide,ConnectionFormGuide} from './BankConnectionGuide';
import './bank-connections.css';

type Provider={id:string;name:string;category:'bank'|'platform';code:string;color:string;ready:boolean;environments?:string[];description:string;requirements:string[];docsUrl:string;fields:{key:string;label:string;secret?:boolean;required?:boolean;placeholder?:string;options?:{value:string;label:string}[]}[];caution?:string};
type Connection={id:string;providerId:string;name:string;environment:'production'|'sandbox';accountMasked:string;status:'pending'|'connected'|'partial'|'error'|'syncing';lastSync:string|null;error:string|null;balances:{id:string;currency:string;amount:string}[];transactions:{id:string;date:string;description:string;amount:string;currency:string}[];warnings:string[];syncDays:number;autoSync:boolean;createdAt:string};
type BankingState={providers:Provider[];connections:Connection[];storage:'memory';autoSyncMinutes:number};
const statusText:Record<Connection['status'],string>={pending:'待完成接入',connected:'已连接',partial:'部分数据可用',error:'连接异常',syncing:'正在同步'};
const dateText=(value:string|null)=>{if(!value)return '尚未同步';const d=new Date(value);return Number.isNaN(d.valueOf())?value:d.toLocaleString('zh-CN',{hour12:false})};
const amountText=(value:string)=>{const match=String(value).match(/^(-?)(\d+)(\.\d+)?$/);return match?`${match[1]}${match[2].replace(/\B(?=(\d{3})+(?!\d))/g,',')}${match[3]||'.00'}`:String(value)};

async function request<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),120000);
 try{
  const response=await fetch(`/api/banking${path}`,{method,headers:{'X-Banking-Request':'1',...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:controller.signal});
  const contentType=response.headers.get('content-type')||'';
  if(!contentType.includes('application/json'))throw new Error('本机接入服务未启动。请使用项目的 npm run dev 启动后重试。');
  const data=await response.json();
  if(!response.ok)throw new Error(typeof data.error==='string'?data.error:'请求未完成，请稍后重试。');
  return data as T;
 }catch(error){
  if(error instanceof Error&&error.name==='AbortError')throw new Error('本次请求超时，请检查连接状态后重试。');
  throw error;
 }finally{clearTimeout(timer)}
}

function ConnectDialog({provider,onClose,onSaved}:{provider:Provider;onClose:()=>void;onSaved:(connection:Connection)=>void}){
 const environments=provider.environments?.filter(e=>e==='production'||e==='sandbox')||['production','sandbox'];
 const [name,setName]=useState(`${provider.name}账户`),[accountNumber,setAccountNumber]=useState(''),[environment,setEnvironment]=useState<'production'|'sandbox'>(environments.includes('production')?'production':'sandbox');
 const [credentials,setCredentials]=useState<Record<string,string>>({}),[autoSync,setAutoSync]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const dialog=useRef<HTMLDivElement>(null),busyRef=useRef(false);
 const close=()=>{if(!busyRef.current){setCredentials({});onClose()}};
 useEffect(()=>{
  const previous=document.activeElement as HTMLElement|null;
  const oldOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  dialog.current?.querySelector<HTMLInputElement>('input')?.focus();
  const onKey=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.preventDefault();if(!busyRef.current)onClose()}
   if(e.key!=='Tab')return;
   const targets=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]')||[]).filter(element=>element.getClientRects().length>0);
   const first=targets[0],last=targets[targets.length-1];
   if(!first){e.preventDefault();dialog.current?.focus();return}
   if(e.shiftKey&&(document.activeElement===first||!dialog.current?.contains(document.activeElement))){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  };
  document.addEventListener('keydown',onKey);
  return()=>{document.removeEventListener('keydown',onKey);document.body.style.overflow=oldOverflow;previous?.focus()};
 },[onClose]);
 async function submit(e:FormEvent){
  e.preventDefault();if(busyRef.current)return;
  busyRef.current=true;setBusy(true);setError('');
  try{
   const data=await request<{connection:Connection}>('/connections','POST',{providerId:provider.id,name:name.trim(),environment,accountNumber:accountNumber.trim(),credentials,autoSync:provider.ready&&autoSync});
   setCredentials({});onSaved(data.connection);
  }catch(err){setCredentials({});setError((err as Error).message)}
  finally{busyRef.current=false;setBusy(false)}
 }
 return <div className="overlay bc-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
  <div ref={dialog} className="modal bc-dialog" role="dialog" aria-modal="true" aria-labelledby="bc-dialog-title" tabIndex={-1}>
   <div className="modal-head"><div><span className="bc-kicker">{provider.category==='bank'?'银行账户':'跨境收款平台'}</span><h2 id="bc-dialog-title">{provider.ready?'连接':'准备接入'}{provider.name}</h2></div><button type="button" className="icon-button" aria-label="关闭接入窗口" disabled={busy} onClick={close}><X/></button></div>
   <form onSubmit={submit} autoComplete="off">
    <div className="modal-body">
     <div className={'bc-info '+(!provider.ready?'bc-info-amber':'')}><ShieldCheck size={19}/><div><strong>{provider.ready?'授权后读取余额与交易流水':'此通道尚未完成接口适配'}</strong><p>{provider.ready?'请填写平台官方签发、具有查询权限的 API 凭证。不会发起付款或转账。':'可先登记账户资料。银行或平台开通接口并完成适配后，才能验证授权和读取真实数据。'}</p></div></div>
     <ConnectionFormGuide providerId={provider.id} name={provider.name}/>
     {provider.caution&&<p className="bc-caution"><AlertCircle size={16}/>{provider.caution}</p>}
     <fieldset disabled={busy} className="bc-fields">
      <div className="bc-form-field"><label htmlFor="bc-connection-name">账户名称</label><input id="bc-connection-name" name="connectionName" value={name} onChange={e=>setName(e.target.value)} required maxLength={80} placeholder="例如：公司美元收款账户"/><ConnectionFieldGuide providerId={provider.id} fieldKey="name"/></div>
      <div className="bc-form-field"><label htmlFor="bc-account-number">{provider.category==='bank'?'银行卡号 / 对公账号':'账户标识（可选）'}</label><input id="bc-account-number" name="accountNumber" value={accountNumber} onChange={e=>setAccountNumber(e.target.value)} required={!provider.ready&&provider.category==='bank'} maxLength={80} placeholder={provider.category==='bank'?'填写待接入的对公账号':'仅作备注，实际账户范围由平台授权决定'}/><small>列表仅显示尾号；卡号本身不能授权读取数据。</small><ConnectionFieldGuide providerId={provider.id} fieldKey="accountNumber"/></div>
      {provider.ready&&<div className="bc-form-field"><label htmlFor="bc-environment">连接环境</label><select id="bc-environment" value={environment} onChange={e=>setEnvironment(e.target.value as 'production'|'sandbox')}><option value="production" hidden={!environments.includes('production')}>正式环境 · 读取真实账户</option>{environments.includes('sandbox')&&<option value="sandbox">测试环境 · 读取平台测试数据</option>}</select><ConnectionFieldGuide providerId={provider.id} fieldKey="environment"/></div>}
      {provider.fields.map(field=><div className="bc-form-field" key={field.key}><label htmlFor={`bc-field-${field.key}`}>{field.label}</label>{field.options?<select id={`bc-field-${field.key}`} name={field.key} required={field.required} value={credentials[field.key]||''} onChange={e=>setCredentials(prev=>({...prev,[field.key]:e.target.value}))}><option value="">请选择后台分配的网关</option>{field.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>:<input id={`bc-field-${field.key}`} name={field.key} type={field.secret?'password':'text'} autoComplete={field.secret?'new-password':'off'} spellCheck={false} value={credentials[field.key]||''} onChange={e=>setCredentials(prev=>({...prev,[field.key]:e.target.value}))} required={field.required} placeholder={field.placeholder} maxLength={field.secret?4096:256}/>}<ConnectionFieldGuide providerId={provider.id} fieldKey={field.key}/></div>)}
      {provider.ready&&<label className="bc-checkbox"><input type="checkbox" checked={autoSync} onChange={e=>setAutoSync(e.target.checked)}/><span>启用自动同步<small>本机服务运行时每 15 分钟读取一次，首次连接立即读取近 30 天流水。</small></span></label>}
     </fieldset>
     {error&&<div className="bc-error" role="alert">{error}<br/>授权凭证已清空，请核对后重新填写。</div>}
     <p className="bc-memory-note">凭证、接入资料和读取结果仅保留在本机服务内存中。刷新页面可继续使用，重启服务后需重新连接。</p>
    </div>
    <div className="modal-footer"><span>{provider.ready?'仅查询余额与流水':'保存资料不会开始读取数据'}</span><div className="actions"><button type="button" disabled={busy} onClick={close}>取消</button><button type="submit" className="primary" disabled={busy}>{busy?(provider.ready?'正在验证并读取…':'正在保存…'):(provider.ready?'验证并连接':'保存接入资料')}</button></div></div>
   </form>
  </div>
 </div>;
}

export default function BankConnections({refreshToken=0}:{refreshToken?:number}){
 const [state,setState]=useState<BankingState|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [category,setCategory]=useState<'all'|'bank'|'platform'>('all'),[provider,setProvider]=useState<Provider|null>(null),[selected,setSelected]=useState('');
 const [action,setAction]=useState(''),[search,setSearch]=useState(''),[currency,setCurrency]=useState('all'),[tablePage,setTablePage]=useState(1);
 const [guideProviderId,setGuideProviderId]=useState('airwallex');
 const guideHeading=useRef<HTMLHeadingElement>(null);
 const active=useRef(true),serial=useRef(0),mutating=useRef(false);
 const closeDialog=useCallback(()=>setProvider(null),[]);
 const load=useCallback(async(silent=false)=>{
  if(mutating.current)return;
  const requestId=++serial.current;if(!silent)setLoading(true);
  try{const data=await request<BankingState>('/state');if(active.current&&requestId===serial.current){setState(data);setError('')}}
  catch(err){if(active.current&&requestId===serial.current)setError((err as Error).message)}
  finally{if(active.current&&requestId===serial.current)setLoading(false)}
 },[]);
 useEffect(()=>{active.current=true;void load();const timer=setInterval(()=>void load(true),10000);return()=>{active.current=false;serial.current++;clearInterval(timer)}},[load,refreshToken]);
 useEffect(()=>{if(notice){const timer=setTimeout(()=>setNotice(''),5500);return()=>clearTimeout(timer)}},[notice]);
 useEffect(()=>{setTablePage(1);setSearch('');setCurrency('all')},[selected]);
 const openMetric=useMetricDetails();
 const connections=state?.connections||[];
 const connection=connections.find(c=>c.id===selected)||connections[0];
 const selectedProvider=state?.providers.find(p=>p.id===connection?.providerId);
 const connectedCount=connections.filter(c=>c.status==='connected'||c.status==='partial').length;
 const pendingCount=connections.filter(c=>c.status==='pending').length;
 const transactions=(connection?.transactions||[]).filter(t=>(currency==='all'||t.currency===currency)&&`${t.description} ${t.id}`.toLowerCase().includes(search.toLowerCase())).slice().sort((a,b)=>b.date.localeCompare(a.date));
 const pages=Math.max(1,Math.ceil(transactions.length/20)),currentPage=Math.min(tablePage,pages);
 const currencies=Array.from(new Set((connection?.transactions||[]).map(t=>t.currency))).sort();
 function showGuide(id=guideProviderId){
  setGuideProviderId(id);
  requestAnimationFrame(()=>{const heading=guideHeading.current;if(!heading)return;heading.focus({preventScroll:true});heading.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})});
 }
 async function mutate(item:Connection,method:string,suffix='',body?:unknown){
  if(mutating.current)return;
  mutating.current=true;serial.current++;setAction(item.id);setError('');
  try{
   const result=await request<{connection?:Connection}>(`/connections/${encodeURIComponent(item.id)}${suffix}`,method,body);
   if(method==='DELETE'){setState(prev=>prev?{...prev,connections:prev.connections.filter(c=>c.id!==item.id)}:prev);if(selected===item.id)setSelected('');setNotice('已移除连接及本机内存中的授权资料。')}
   else if(result.connection){const next=result.connection;setState(prev=>prev?{...prev,connections:prev.connections.map(c=>c.id===item.id?next:c)}:prev);if(suffix)setNotice(next.status==='connected'?'同步完成。':'同步已结束，请查看连接状态和提示。')}
  }catch(err){setError((err as Error).message)}
  finally{mutating.current=false;setAction('');void load(true)}
 }
 return <div className="bank-connections">
  <nav className="subpage-bar" aria-label="企业现金流二级界面"><span className="subpage-caption">企业现金流 · 二级界面切换</span><div className="subpage-tabs">{[['cashflow','企业现金流'],['accounts','账户与银行卡'],['bank_connections','银行与平台接入'],['cashflow_ledger','资金流转轨迹'],['cashflow_payables','企业待付款'],['cashflow_receivables','企业待收款']].map(([id,label])=><button key={id} type="button" className={'subpage-tab '+(id==='bank_connections'?'active':id==='cashflow'?'parent-tab':'')} aria-current={id==='bank_connections'?'page':undefined} onClick={()=>{location.hash=id}}>{label}{id!=='cashflow'&&<small>二级</small>}</button>)}</div></nav>
  <section className="hero bc-hero"><div><div className="eyebrow">FINANCE / 企业现金流 / API 接入</div><h1>连接账户，让资金动态自动更新</h1><p>集中接入银行与跨境收款平台，查看授权账户的原币余额和近 30 天交易流水。</p></div><div className="bc-guide-hero-actions"><button type="button" disabled={!state?.providers.length} onClick={()=>showGuide()}><BookOpen size={16}/>查看操作步骤</button><button type="button" disabled={loading||Boolean(action)} onClick={()=>void load()}><RefreshCw size={16} className={loading?'bc-spin':''}/>{loading?'正在读取…':'刷新连接状态'}</button></div></section>
  <div className="bc-info"><ShieldCheck size={20}/><div><strong>官方授权 · 仅查询数据</strong><p>填写官方 API 凭证后才能读取数据。当前仅本页面显示接入结果，企业现金流其他页面仍使用原有示例台账。</p></div></div>
  {error&&<div className="bc-error" role="alert"><AlertCircle size={18}/><span>{error}</span><button type="button" onClick={()=>void load()}>重试</button></div>}
  <div className="bc-summary"><div {...metricAction(()=>openMetric({title:'已连接账户',columns:['账户','状态','最近同步'],rows:connections.filter(c=>c.status==='connected'||c.status==='partial').map(c=>[c.name,statusText[c.status],dateText(c.lastSync)])}),'已连接账户')}><PlugZap/><span>已连接账户<strong>{connectedCount}<small>个</small></strong></span></div><div {...metricAction(()=>openMetric({title:'待完成接入',columns:['账户','状态'],rows:connections.filter(c=>c.status==='pending').map(c=>[c.name,statusText[c.status]])}),'待完成接入')}><Clock/><span>待完成接入<strong>{pendingCount}<small>个</small></strong></span></div><div {...metricAction(()=>openMetric({title:'自动读取设置',description:'仅在本机服务运行且授权有效时自动读取；可在账户详情中调整是否启用。',columns:['账户','自动读取','最近同步'],rows:connections.map(c=>[c.name,c.autoSync?'每 '+(state?.autoSyncMinutes||15)+' 分钟':'未启用',dateText(c.lastSync)])}),'自动读取频率')}><RefreshCw/><span>自动读取频率<strong>{state?.autoSyncMinutes||15}<small>分钟</small></strong></span></div><div {...metricAction(()=>openMetric({title:'接入数据保留方式',columns:['项目','说明'],rows:[['接口连接','凭证与读取结果仅在本机服务运行期间保留。'],['服务重启','需重新连接授权账户。'],['余额与流水','以对应账户显示的同步时间和授权读取范围为准。']]}),'数据保留方式')}><ShieldCheck/><span>数据保留方式<strong className="bc-summary-text">本机运行期间</strong><small>重启服务后需重新连接</small></span></div></div>
  <section className="bc-provider-section" aria-labelledby="bc-provider-title"><div className="bc-section-heading"><div><h2 id="bc-provider-title">选择接入银行或平台</h2><p>可配置多个账户，正式与测试环境分别标记。</p></div><div className="bc-category" role="group" aria-label="筛选接入渠道">{([['all','全部'],['bank','国内银行'],['platform','跨境平台']] as const).map(([key,label])=><button type="button" key={key} aria-pressed={category===key} onClick={()=>setCategory(key)}>{label}</button>)}</div></div>
   {state?<div className="bc-provider-grid">{state.providers.filter(p=>category==='all'||p.category===category).map(p=><article className="card bc-provider" key={p.id} {...metricAction(()=>showGuide(p.id),p.name+'操作步骤')}><div className="bc-provider-top"><span className="bc-provider-icon" style={{color:p.color,background:`${p.color}12`}}>{p.category==='bank'?<Landmark size={23}/>:<Globe size={23}/>}</span><div><h3>{p.name}</h3><span className="bc-provider-code">{p.code}</span></div><span className={'bc-status '+(p.ready?'bc-status-ready':'bc-status-pending')}>{p.ready?'可验证授权':'需完成适配'}</span></div><p>{p.description}</p><div className="bc-provider-bottom"><button type="button" className="bc-guide-link" aria-label={`${p.name}操作步骤`} onClick={()=>showGuide(p.id)}><BookOpen size={15}/>操作步骤</button><button type="button" onClick={()=>setProvider(p)}><Plus size={16}/>{p.ready?'连接账户':'准备接入'}</button></div></article>)}</div>:<div className="card bc-empty"><PlugZap size={30}/><h3>{loading?'正在读取接入渠道…':'接入服务暂不可用'}</h3><p>{loading?'请稍候。':'请启动本机服务后点击“重试”。'}</p></div>}
  </section>
  {state&&<BankConnectionGuide providers={state.providers} selectedId={guideProviderId} onSelect={setGuideProviderId} onConnect={id=>{const match=state.providers.find(item=>item.id===id);if(match)setProvider(match)}} headingRef={guideHeading}/>}
  <section className="bc-accounts-section" aria-labelledby="bc-accounts-title"><div className="bc-section-heading"><div><h2 id="bc-accounts-title">我的账户连接 <span>{connections.length}</span></h2><p>只有成功读取到的余额与流水会显示在这里。</p></div><span className="bc-memory-label"><ShieldCheck size={15}/>凭证不保存在浏览器</span></div>
   {!connections.length?<div className="card bc-empty"><Wallet size={32}/><h3>还没有连接账户</h3><p>选择上方银行或平台开始接入。这里只展示授权读取的数据，不填充示例余额。</p></div>:<>
    <div className="bc-connection-list">{connections.map(c=><button type="button" key={c.id} className={'bc-connection-tab '+(c.id===connection?.id?'selected':'')} aria-pressed={c.id===connection?.id} onClick={()=>setSelected(c.id)}><span><strong>{c.name}</strong><small>{state?.providers.find(p=>p.id===c.providerId)?.name} · {c.accountMasked||'API 授权账户'}</small></span><span className={'bc-status bc-status-'+c.status}>{statusText[c.status]}</span></button>)}</div>
    {connection&&<section className="card bc-account-detail" aria-label={`${connection.name}数据`}>
     <div className="bc-account-heading"><div><div className="bc-account-title"><h3>{connection.name}</h3><span className={'bc-environment '+(connection.environment==='sandbox'?'sandbox':'')}>{connection.environment==='sandbox'?'测试数据':'正式环境'}</span><span className={'bc-status bc-status-'+connection.status}>{statusText[connection.status]}</span></div><p>{selectedProvider?.name} · {connection.accountMasked||'API 授权账户'} · 最近同步：{dateText(connection.lastSync)}</p></div><div className="actions"><button type="button" disabled={Boolean(action)||!selectedProvider?.ready||connection.status==='syncing'} onClick={()=>void mutate(connection,'POST','/sync')}><RefreshCw size={15} className={action===connection.id?'bc-spin':''}/>{action===connection.id?'处理中…':'立即同步'}</button><button type="button" className="bc-remove" disabled={Boolean(action)} onClick={()=>{if(window.confirm(`移除“${connection.name}”的连接？本机内存中的凭证和读取结果将一并清除，不会关闭银行或平台账户。`))void mutate(connection,'DELETE')}}><Unplug size={15}/>移除</button></div></div>
     {connection.error&&<div className="bc-inline-error" role="alert"><AlertCircle size={17}/>{connection.error}</div>}
     {connection.warnings?.map((warning,i)=><div className="bc-warning" key={i}><AlertCircle size={16}/>{warning}</div>)}
     {connection.status==='pending'?<div className="bc-pending-detail"><Clock size={24}/><div><h4>已登记资料，尚未连接</h4><p>需要完成官方接口开通与通道适配。当前没有读取任何账户余额或流水。</p><a href={selectedProvider?.docsUrl} target="_blank" rel="noreferrer">了解接入要求 <ExternalLink size={13}/></a></div></div>:<>
      <div className="bc-sync-setting"><label className="bc-checkbox"><input type="checkbox" checked={connection.autoSync} disabled={Boolean(action)} onChange={e=>void mutate(connection,'PATCH','',{autoSync:e.target.checked})}/><span>每 {state?.autoSyncMinutes||15} 分钟自动同步</span></label><span>仅在本机服务运行且授权有效时执行</span></div>
      <div className="bc-balances"><div className="bc-subheading"><h4>可用余额</h4><span>按原币展示，不跨币种合计</span></div>{connection.balances.length?<div className="bc-balance-grid">{connection.balances.map((balance,i)=><div key={`${balance.id}-${i}`} {...metricAction(()=>openMetric({title:balance.currency+' 账户余额',summary:amountText(balance.amount),description:'账户 '+balance.id+'；以下为本连接已读取的同币种流水，余额与流水时间范围可能不同。',columns:['交易时间','流水号','摘要','金额'],rows:connection.transactions.filter(t=>t.currency===balance.currency).map(t=>[dateText(t.date),t.id,t.description,amountText(t.amount)])}),balance.currency+'余额与流水')}><span>{balance.currency}</span><strong>{amountText(balance.amount)}</strong><small>账户 {balance.id}</small></div>)}</div>:<p className="bc-no-data">尚未读取到余额。授权失败或权限不足时，请核对平台凭证。</p>}</div>
      <div className="bc-ledger"><div className="bc-ledger-heading"><div><h4>近 {connection.syncDays||30} 天交易流水 <span>{transactions.length} 笔</span></h4><p>以平台接口返回为准；余额与流水可能需要不同查询权限。</p></div><div className="bc-ledger-filters"><div className="bc-search"><Search size={16}/><input aria-label="搜索流水" placeholder="搜索摘要或流水号" value={search} onChange={e=>{setSearch(e.target.value);setTablePage(1)}}/></div><select aria-label="流水币种" value={currency} onChange={e=>{setCurrency(e.target.value);setTablePage(1)}}><option value="all">全部币种</option>{currencies.map(c=><option key={c}>{c}</option>)}</select></div></div>
       {transactions.length?<><div className="table-scroll"><table><thead><tr><th>交易时间</th><th>流水号 / 摘要</th><th>币种</th><th className="bc-number">收支金额</th><th>详情</th></tr></thead><tbody>{transactions.slice((currentPage-1)*20,currentPage*20).map((t,i)=><tr key={`${t.id}-${i}`}><td>{dateText(t.date)}</td><td><span className="bc-transaction-id">{t.id}</span><small>{t.description||'无摘要'}</small></td><td>{t.currency}</td><td className={'bc-number '+(t.amount.startsWith('-')?'bc-debit':'bc-credit')}>{amountText(t.amount)}</td><td><RecordDetailsButton record={t} /></td></tr>)}</tbody></table></div><div className="bc-pagination"><span>共 {transactions.length} 笔 · 每页 20 笔</span><div><button type="button" disabled={currentPage<=1} onClick={()=>setTablePage(p=>Math.max(1,p-1))}>上一页</button><span>{currentPage} / {pages}</span><button type="button" disabled={currentPage>=pages} onClick={()=>setTablePage(p=>p+1)}>下一页</button></div></div></>:<div className="bc-no-data">{search||currency!=='all'?'没有符合筛选条件的流水。':connection.status==='connected'?'该查询期间没有返回交易流水。':'尚未取得流水，请查看授权状态及上方提示。'}</div>}
      </div>
     </>}
    </section>}
   </>}
  </section>
  <p className="bc-footnote"><ShieldCheck size={16}/>本页面只查询账户数据。所有连接和数据保留在本机服务内存中，重启后清空；其他财务模块仍为示例数据。</p>
  {provider&&<ConnectDialog provider={provider} onClose={closeDialog} onSaved={c=>{serial.current++;setState(prev=>prev?{...prev,connections:[...prev.connections.filter(item=>item.id!==c.id),c]}:prev);setSelected(c.id);setProvider(null);setNotice(c.status==='pending'?'接入资料已登记，尚未连接或读取数据。':c.status==='connected'?'账户连接完成，已读取可用数据。':'授权验证已结束，请查看账户状态和提示。');void load(true)}}/>}
  {notice&&<div className="toast" role="status"><CheckCircle2 size={18}/>{notice}</div>}
 </div>;
}
