import {useSellerUpdates} from './sellerUpdates';
import ProductEstimates from './ProductEstimates';
import FinancialFeePage from './FinancialFeePage';
import RecordDetailsButton from './RecordDetails';
import ShopFeePage from './ShopFeePage';
import TikTokConnection from './TikTokConnection';
import CashflowWorkspace from './CashflowWorkspace';
import EnterpriseFinance from './EnterpriseFinance';
import {applyPaymentChange,readLocalPayments,PAYMENT_STORAGE_KEY} from './localPayments';
import {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Wallet,LayoutDashboard,FileText,CircleCheck,BookOpen,Plus,ChevronRight,ChevronDown,RefreshCw,RotateCcw,Leaf,Clock,Search,X,ArrowUpRight,Building2,ShieldCheck,Menu,Truck,Users,Landmark,CreditCard,ArrowRightLeft,Package,Percent,Megaphone,Calculator} from 'lucide-react';
import './style.css';
import './refined.css';
import FinanceModules from './FinanceModules';
import ShopOverview from './ShopOverview';
import {MetricDetailsProvider} from './MetricDetails';
import TikTokOrderPage from './TikTokOrderPage';
import BankConnections from './BankConnections';
import {loadDemoPayments} from './demoData';
import {ApprovalDesk,ApprovalRules,Field,PaymentForm,money,type PaymentData,type Save} from './PaymentCenter';
import PaymentOverview from './PaymentOverview';
import './payments.css';
type Page='tiktok_connection'|'affiliate'|'smart_promotion'|'fbt'|'business'|'income'|'receipt_forecast'|'goods'|'shipping'|'commission'|'ad_cost'|'refund_cost'|'profit'|'enterprise'|'procurement'|'firstmile'|'storage'|'reimbursement'|'marketing'|'labor'|'cashflow'|'bank_connections'|'accounts'|'cashflow_ledger'|'cashflow_payables'|'cashflow_receivables'|'create'|'approvals'|'settings'|'payment_center';
const pages:{id:Page;name:string;icon:typeof Wallet;parent?:Page}[]=[
 {id:'business',name:'店铺总览',icon:LayoutDashboard},
 {id:'income',name:'订单收入',icon:LayoutDashboard,parent:'business'},
 {id:'receipt_forecast',name:'预计回款收入',icon:Calculator,parent:'business'},
 {id:'goods',name:'商品成本',icon:BookOpen,parent:'business'},
 {id:'shipping',name:'物流费用',icon:Wallet,parent:'business'},
 {id:'commission',name:'平台佣金',icon:Percent,parent:'business'},
 {id:'ad_cost',name:'广告成本',icon:Megaphone,parent:'business'},
 {id:'refund_cost',name:'退款成本',icon:RotateCcw,parent:'business'},
 {id:'affiliate',name:'联盟佣金',icon:Users,parent:'business'},
 {id:'smart_promotion',name:'智能推广费用',icon:Megaphone,parent:'business'},
 {id:'fbt',name:'FBT 操作费用',icon:Package,parent:'business'},
 {id:'profit',name:'企业利润',icon:LayoutDashboard},
 {id:'enterprise',name:'公司成本',icon:Wallet,parent:'profit'},
 {id:'procurement',name:'采购成本',icon:BookOpen,parent:'profit'},
 {id:'reimbursement',name:'报销成本',icon:FileText,parent:'profit'},
 {id:'firstmile',name:'头程整柜物流费用',icon:Truck,parent:'profit'},
 {id:'storage',name:'仓储成本',icon:Package,parent:'profit'},
 {id:'marketing',name:'广告成本',icon:Wallet,parent:'profit'},
 {id:'labor',name:'人力成本',icon:Users,parent:'profit'},
 {id:'cashflow',name:'企业现金流',icon:Landmark},
 {id:'accounts',name:'账户与银行卡',icon:CreditCard,parent:'cashflow'},
 {id:'bank_connections',name:'银行与平台接入',icon:ShieldCheck,parent:'cashflow'},
 {id:'cashflow_ledger',name:'资金流转轨迹',icon:ArrowRightLeft,parent:'cashflow'},
 {id:'cashflow_payables',name:'企业待付款',icon:Clock,parent:'cashflow'},
 {id:'cashflow_receivables',name:'企业待收款',icon:ArrowUpRight,parent:'cashflow'},
 {id:'payment_center',name:'报销与付款中心',icon:CircleCheck},
 {id:'create',name:'发起付款',icon:FileText,parent:'payment_center'},
 {id:'approvals',name:'审批与付款',icon:CircleCheck,parent:'payment_center'},
 {id:'settings',name:'流程设置',icon:BookOpen,parent:'payment_center'},
 {id:'tiktok_connection',name:'TikTok 账号连接',icon:ShieldCheck},
];
const paymentPages:Page[]=['payment_center','create','approvals','settings'];
const readPage=():Page=>{
 const id=location.hash.slice(1).split('?')[0];
 if(id==='overview')return 'payment_center';
 if(id==='cashflow_plan')return 'cashflow';
 return pages.find(p=>p.id===id)?.id||'business';
};

const redirectLegacyCashflow=()=>{
 if(/^#cashflow_plan(?=\?|$)/.test(location.hash)){
  history.replaceState(history.state,'','#cashflow');
 }
};

const readPaymentId=()=>new URLSearchParams(location.hash.split('?')[1]).get('payment')||'';

function App(){
 const [page,setPage]=useState<Page>(readPage),[data,setData]=useState<PaymentData|null>(null),
  [paymentId,setPaymentId]=useState(readPaymentId),
  [error,setError]=useState(''),[toast,setToast]=useState(''),
  [query,setQuery]=useState(''),[tab,setTab]=useState('审批规则'),
  [modal,setModal]=useState<'supplier'|'contract'|'rate'|null>(null),
  [mobile,setMobile]=useState(false),[rateCurrency,setRateCurrency]=useState('USD');
 const [refreshToken,setRefreshToken]=useState(0);
 useSellerUpdates(()=>setRefreshToken(v=>v+1));
 const request=useRef(0);
 const [busy,setBusy]=useState(false);
 const saving=useRef(false),currentData=useRef<PaymentData|null>(null);
 const [expanded,setExpanded]=useState<Record<string,boolean>>(()=>{
  const parent=pages.find(p=>p.id===readPage())?.parent;
  return parent?{[parent]:true}:{};
 });
 const load=async(silent=false)=>{
  const serial=++request.current;
  try{
   const result=readLocalPayments(await loadDemoPayments<PaymentData>());
   if(serial!==request.current)return false;
   currentData.current=result;setData(result);
   if(!silent)setError('');
   return true;
  }catch(e){
   if(serial===request.current&&!silent)setError((e as Error).message);
   return false;
  }
 };
 useEffect(()=>{
  redirectLegacyCashflow();
  void load();
  const onHashChange=()=>{
   redirectLegacyCashflow();
   const next=readPage();
   const parent=pages.find(p=>p.id===next)?.parent;
   if(parent)setExpanded(prev=>({...prev,[parent]:true}));
   setPage(next);setPaymentId(readPaymentId());setError('');setQuery('');setMobile(false);
   window.scrollTo(0,0);
  };
  const onStorage=(event:StorageEvent)=>{if(event.key===PAYMENT_STORAGE_KEY)void load()};
  addEventListener('hashchange',onHashChange);addEventListener('storage',onStorage);
  return()=>{removeEventListener('hashchange',onHashChange);removeEventListener('storage',onStorage)};
 },[]);
 useEffect(()=>{if(toast){const timer=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(timer)}},[toast]);
 useEffect(()=>{
  if(!modal)return;
  const listener=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!busy){setModal(null);setError('')}};
  const old=document.body.style.overflow;
  document.body.style.overflow='hidden';addEventListener('keydown',listener);
  return()=>{document.body.style.overflow=old;removeEventListener('keydown',listener)};
 },[modal,busy]);
 const go=(id:Page)=>{
  const parent=pages.find(p=>p.id===id)?.parent;
  if(parent)setExpanded(prev=>({...prev,[parent]:true}));
  location.hash=id;setPage(id);setPaymentId('');setMobile(false);setQuery('');setError('');
 };
 const save:Save=async(path,method,body,message)=>{
  if(saving.current||!currentData.current)return false;
  saving.current=true;setBusy(true);setError('');
  try{
   const base=readLocalPayments(currentData.current);
   const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date()).replace(' ','T')+'+08:00';
   const next=applyPaymentChange(base,path,method,body as Record<string,any>,now,'LOCAL-'+crypto.randomUUID());
   localStorage.setItem(PAYMENT_STORAGE_KEY,JSON.stringify({version:1,data:next}));
   currentData.current=next;setData(next);setRefreshToken(n=>n+1);setToast(message+'（本机保存）');return true;
  }catch(e){setError('保存失败：'+(e as Error).message);return false}
  finally{saving.current=false;setBusy(false)}
 };
 if(!data)return <div className="loading"><Wallet size={38}/><h2>财务工作台</h2>
  <p>{error||'正在读取示例数据…'}</p><button onClick={()=>load()}>重新加载</button></div>;
 const currentMeta=pages.find(p=>p.id===page);
 const parentMeta=currentMeta?.parent?pages.find(p=>p.id===currentMeta.parent):undefined;
 const topPages=pages.filter(p=>!p.parent);
 return <><aside className={mobile?'sidebar shown':'sidebar'}><div className="brand"><div className="brand-icon"><Leaf size={25}/></div><div>YassClean<small>TikTok 经营财务</small></div></div><div className="nav-label">工作空间</div><div className="nav-parent"><Wallet size={22}/>财务</div><nav>{topPages.map(p=>{
  const subs=pages.filter(c=>c.parent===p.id);
  if(!subs.length){
   return <button key={p.id} className={page===p.id?'nav-item active':'nav-item'} onClick={()=>go(p.id)}><p.icon size={18}/><span>{p.name}</span></button>;
  }
  const isOpen=Boolean(expanded[p.id]);
  const hasActiveChild=subs.some(c=>c.id===page);
  return (
   <div key={p.id} className={'nav-group '+(isOpen?'open':'')}>
    <div className={'nav-parent-row '+(page===p.id?'active':hasActiveChild?'child-active':'')}>
     <button
      type="button"
      className={'nav-item nav-group-main '+(page===p.id?'active':hasActiveChild?'child-active':'')}
      onClick={()=>{
       if(page===p.id){setExpanded(prev=>({...prev,[p.id]:!prev[p.id]}));}
       else{
        if(p.id!=='payment_center')setExpanded(prev=>({...prev,[p.id]:true}));
        go(p.id);
       }
      }}
     >
      <p.icon size={18}/>
      <span>{p.name}</span>
     </button>
     <button
      type="button"
      className="nav-toggle"
      aria-expanded={isOpen}
      aria-label={(isOpen?'收起':'展开')+p.name+'二级界面'}
      title={(isOpen?'收起':'展开')+p.name+'二级界面'}
      onClick={e=>{e.stopPropagation();setExpanded(prev=>({...prev,[p.id]:!prev[p.id]}))}}
     >
      <span className="nav-sub-count">{subs.length}</span>
      <ChevronDown size={15} className={'nav-chevron '+(isOpen?'open':'')}/>
     </button>
    </div>
    {isOpen&&(
     <div className="nav-sub" role="group" aria-label={p.name+'二级界面'}>
      {subs.map(sub=>(
       <button
        key={sub.id}
        type="button"
        className={'nav-item nav-sub-item '+(page===sub.id?'active':'')}
        aria-current={page===sub.id?'page':undefined}
        onClick={()=>go(sub.id)}
       >
        <sub.icon size={16}/>
        <span>{sub.name}</span>
       </button>
      ))}
     </div>
    )}
   </div>
  );
 })}</nav><div className="sidebar-bottom"><div className="local-card"><Leaf size={25}/><strong>{page==='bank_connections'?'本机账户接入':'财务演示工作台'}</strong><p>{page==='bank_connections'?'经官方授权读取账户数据。':'示例与本机申报记录。'}</p></div><p className="local-dot">{page==='bank_connections'?'本机接入 · 仅查询':'本机演示 · 可保存'}</p></div></aside><div className={paymentPages.includes(page)?'app payment-area':'app'}><header><div className="breadcrumb"><button className="icon-button mobile-menu" aria-label="展开导航" onClick={()=>setMobile(!mobile)}><Menu/></button><span>财务</span>{parentMeta&&<><ChevronRight size={16}/><button type="button" className="breadcrumb-link" onClick={()=>go(parentMeta.id)}>{parentMeta.name}</button></>}<ChevronRight size={16}/><strong>{currentMeta?.name}</strong></div><div className="header-right"><span className="workspace-tag"><Building2 size={18}/>{page==='bank_connections'?'本机接入空间':'演示工作空间'}</span><i/><button className="icon-button" title="刷新数据" aria-label="刷新数据" onClick={async()=>{
  if(page==='bank_connections'){setRefreshToken(v=>v+1);return}
  if(await load()){setRefreshToken(v=>v+1);setToast('数据已刷新')}
 }}><RefreshCw size={20}/></button><span className="avatar">管</span><span>管理员</span></div></header>
 <main>{page==='fbt'?<div className="commerce sf-page"><h1>FBT 操作费用</h1><ProductEstimates refreshToken={refreshToken}/></div>:['shipping','affiliate','commission'].includes(page)?<FinancialFeePage page={page} refreshToken={refreshToken}/>:page==='tiktok_connection'?<TikTokConnection refreshToken={refreshToken}/>:page==='smart_promotion'?<ShopFeePage page={page} refreshToken={refreshToken}/>:page==='bank_connections'?<BankConnections refreshToken={refreshToken}/>:['income','goods'].includes(page)?<TikTokOrderPage page={page} refreshToken={refreshToken}/>:['business','receipt_forecast','shipping','commission','ad_cost','refund_cost'].includes(page)?<ShopOverview page={page} refreshToken={refreshToken}/>:['profit','enterprise','procurement','reimbursement'].includes(page)?<EnterpriseFinance page={page} payments={data} refreshToken={refreshToken}/>:['cashflow','accounts','cashflow_ledger','cashflow_receivables','cashflow_payables'].includes(page)?<CashflowWorkspace page={page} refreshToken={refreshToken}/>:!paymentPages.includes(page)?<FinanceModules page={page} refreshToken={refreshToken}/>:<>
  <div className="notice"><ShieldCheck size={17}/><strong>本机演示账簿</strong><span>申报和审批仅保存在当前浏览器；确认付款只登记凭证，不执行银行转账。</span></div>
  <section className="hero payment-heading">
   <div><h1>{page==='create'?'发起报销或对公付款':currentMeta?.name}</h1>
    <p>{page==='payment_center'?'查看各付款状态的金额、币种和单据明细。':page==='create'?'填写申请信息并查看预计审批路径。':page==='approvals'?'查看单据进度、核验账户余额并登记付款回单。':'维护审批规则、供应商、合同及参考汇率。'}</p>
   </div>
   <div className="actions">{page==='create'?<button onClick={()=>go('approvals')}>查看审批与付款</button>:
    page==='payment_center'?<>
     <button type="button" onClick={async()=>{if(await load())setToast('数据已刷新')}}><RefreshCw size={17}/>刷新数据</button>
     <button type="button" className="primary" onClick={()=>go('create')}><Plus size={18}/>新建申请</button>
    </>:page==='approvals'?<button className="primary" onClick={()=>go('create')}><Plus size={18}/>新建申请</button>:
    tab!=='审批规则'?<button className="primary" disabled={tab==='汇率'&&!data?.rates.some(r=>r.currency!=='CNY')} onClick={()=>{setError('');setModal(tab==='供应商'?'supplier':tab==='合同'?'contract':'rate')}}>
     <Plus size={18}/>{tab==='汇率'?'维护汇率':`新增${tab}`}</button>:null}</div>
  </section>
  {error&&!modal&&<div role="alert" className="error">{error}<button onClick={()=>setError('')}>关闭</button></div>}
  <div hidden={page!=='payment_center'}><PaymentOverview data={data}/></div>
  {page==='create'&&<PaymentForm data={data} busy={busy} save={save} onCreated={()=>go('approvals')}/>}
  {page==='approvals'&&<ApprovalDesk key={paymentId} initialPaymentId={paymentId} data={data} busy={busy} save={save} newPayment={()=>go('create')}/>}
 {page==='settings'&&<><div className="tabs">{[['审批规则',null],['供应商',data.suppliers.length],['合同',data.contracts.length],['汇率',data.rates.length]].map(([t,n])=><button className={tab===t?'pill selected':'pill'} key={t} onClick={()=>{setTab(String(t));setQuery('')}}>{t}{n!==null&&<b>{n}</b>}</button>)}</div>{tab==='审批规则'?<ApprovalRules key={data.reimbursement_limit} limit={data.reimbursement_limit} busy={busy} save={save}/>:<section className="card"><div className="table-toolbar"><span className="table-label">{tab} <b>{tab==='供应商'?data.suppliers.length:tab==='合同'?data.contracts.length:data.rates.length}</b></span><div className="search"><Search size={19}/><input aria-label="搜索基础资料" placeholder="搜索名称、合同号…" value={query} onChange={e=>setQuery(e.target.value)}/></div></div><div className="table-scroll"><table><thead><tr>{(tab==='供应商'?['供应商','开户行','账号','联系人','建档']:tab==='合同'?['合同号','合同名称','供应商','合同金额','已付 / 占用','剩余可申请']:['币种','名称','参考汇率 → CNY','更新日期','操作']).map(h=><th key={h}>{h}</th>)}<th>详情</th></tr></thead><tbody>{tab==='供应商'?data.suppliers.filter(s=>(s.name+s.contact).includes(query)).map(s=><tr key={s.id}><td>{s.name}</td><td>{s.bank}</td><td className="mono">{s.account}</td><td>{s.contact}<small>{s.phone}</small></td><td>{s.created}</td><td><RecordDetailsButton record={s} /></td></tr>):tab==='合同'?data.contracts.filter(c=>(c.name+c.number).includes(query)).map(c=><tr key={c.id}><td className="mono">{c.number}</td><td>{c.name}</td><td>{data.suppliers.find(s=>s.id===c.supplier_id)?.name}</td><td>{money(c.amount,c.currency)}</td><td>{money(c.paid_amount,c.currency)}<small>占用 {money(c.committed_amount,c.currency)}</small></td><td>{money(c.remaining_amount,c.currency)}</td><td><RecordDetailsButton record={c} /></td></tr>):data.rates.filter(r=>(r.currency+r.name).toLowerCase().includes(query.toLowerCase())).map(r=><tr key={r.currency}><td className="mono">{r.currency}</td><td>{r.name}</td><td>{Number(r.rate)}</td><td>{r.updated}</td><td><button className="text-button" disabled={r.currency==='CNY'} onClick={()=>{setRateCurrency(r.currency);setModal('rate')}}>{r.currency==='CNY'?'基准汇率':'编辑'}</button></td><td><RecordDetailsButton record={r} /></td></tr>)}</tbody></table></div></section>}</>}
 </>}</main><footer><span>YassClean · 财务工作台</span><span><ShieldCheck size={15}/>{page==='bank_connections'?'本机授权查询 · 运行期间保留':'公开演示 · 示例数据'}</span></footer></div>
 {modal&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy){setModal(null);setError('')}}}>
 <div className="modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
  <div className="modal-head"><h2 id="dialog-title">{modal==='supplier'?'新增供应商':modal==='contract'?'新增合同':'维护汇率'}</h2>
   <button className="icon-button" aria-label="关闭弹窗" disabled={busy} onClick={()=>{setModal(null);setError('')}}><X/></button>
  </div>{error&&<div role="alert" className="error modal-error">{error}</div>}
 <form onSubmit={async e=>{e.preventDefault();const fields=Object.fromEntries(new FormData(e.currentTarget));const path=modal==='supplier'?'suppliers':modal==='contract'?'contracts':`rates/${fields.currency}`;const body=modal==='contract'?{...fields,supplier_id:Number(fields.supplier_id)}:fields;const ok=await save(path,modal==='rate'?'PUT':'POST',body,'保存成功');if(ok)setModal(null)}}><div className="modal-body form-grid">{modal==='supplier'?<><Field label="名称" wide><input autoFocus name="name" required maxLength={160}/></Field>{[['bank','开户行'],['account','账号'],['contact','联系人'],['phone','电话']].map(([n,l])=><Field key={n} label={l}><input name={n} required={n!=='phone'} maxLength={n==='bank'?160:n==='phone'?40:80}/></Field>)}</>:modal==='contract'?<><Field label="合同编号"><input autoFocus name="number" required maxLength={80}/></Field><Field label="合同名称"><input name="name" required maxLength={160}/></Field><Field label="供应商" wide><select name="supplier_id" required>{data.suppliers.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></Field><Field label="合同金额"><input name="amount" type="number" min="0.01" max="999999999999" step="0.01" required/></Field><Field label="币种"><select name="currency">{data.rates.map(r=><option key={r.currency}>{r.currency}</option>)}</select></Field></>:<><Field label="币种"><select name="currency" value={rateCurrency} onChange={e=>setRateCurrency(e.target.value)}>{data.rates.filter(r=>r.currency!=='CNY').map(r=><option key={r.currency}>{r.currency}</option>)}</select></Field><Field label="折合人民币汇率"><input key={rateCurrency} name="rate" type="number" min="0.000001" max="100000" step="0.000001" required defaultValue={data.rates.find(r=>r.currency===rateCurrency)?.rate}/></Field><p className="wide muted">更新后仅用于新的申请；历史付款单保留提交时的汇率。</p></>}</div><div className="modal-footer"><span>演示表单</span><div className="actions"><button type="button" disabled={busy} onClick={()=>setModal(null)}>取消</button><button className="primary" disabled={busy}>{busy?'保存中…':'保存'}</button></div></div></form></div></div>}
 {toast&&<div className="toast" role="status"><CircleCheck size={19}/>{toast}</div>}
 </>;
}
createRoot(document.getElementById('root')!).render(<MetricDetailsProvider><App/></MetricDetailsProvider>);
