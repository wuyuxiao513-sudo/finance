import {withExamples} from './applications/examples';
import Expenses from './applications/Expenses';
import {applicationPages,defaultRoles,visiblePayments,type Role} from './applications/ledger';
import {Layers,BarChart3} from 'lucide-react';
import {useSellerUpdates} from './sellerUpdates';
import ProductEstimates from './ProductEstimates';
import FinancialFeePage from './FinancialFeePage';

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
import {type PaymentData,type Save} from './PaymentCenter';
import PaymentOverview from './PaymentOverview';
import './payments.css';
type Page='tiktok_connection'|'affiliate'|'smart_promotion'|'fbt'|'business'|'income'|'receipt_forecast'|'goods'|'shipping'|'commission'|'ad_cost'|'refund_cost'|'profit'|'enterprise'|'procurement'|'firstmile'|'storage'|'reimbursement'|'marketing'|'labor'|'cashflow'|'bank_connections'|'accounts'|'cashflow_ledger'|'cashflow_payables'|'cashflow_receivables'|'create'|'approvals'|'expense_summary'|'categories'|'permissions'|'payment_center';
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
 {id:'payment_center',name:'报销预付款',icon:CircleCheck},
 {id:'create',name:'发起申请',icon:FileText,parent:'payment_center'},
 {id:'approvals',name:'审批记录',icon:CircleCheck,parent:'payment_center'},
 {id:'expense_summary',name:'费用汇总',icon:BarChart3,parent:'payment_center'},
 {id:'categories',name:'类目管理',icon:Layers,parent:'payment_center'},
 {id:'permissions',name:'角色权限',icon:ShieldCheck,parent:'payment_center'},

 {id:'tiktok_connection',name:'TikTok 账号连接',icon:ShieldCheck},
];
const paymentPages:Page[]=['payment_center','create','approvals','categories','permissions','expense_summary'];
const readPage=():Page=>{
 const id=location.hash.slice(1).split('?')[0];
 if(id==='settings'||id==='overview')return 'payment_center';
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
 const [preview,setPreview]=useState<{role:Role;data:PaymentData}|null>(null);
 const [page,setPage]=useState<Page>(readPage),[data,setData]=useState<PaymentData|null>(null),
  [paymentId,setPaymentId]=useState(readPaymentId),
  [error,setError]=useState(''),[toast,setToast]=useState(''),

  [mobile,setMobile]=useState(false);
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
   const result=withExamples(readLocalPayments(await loadDemoPayments<PaymentData>()));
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
   setPage(next);setPaymentId(readPaymentId());setError('');setMobile(false);
   window.scrollTo(0,0);
  };
  const onStorage=(event:StorageEvent)=>{if(event.key===PAYMENT_STORAGE_KEY)void load()};
  addEventListener('hashchange',onHashChange);addEventListener('storage',onStorage);
  return()=>{removeEventListener('hashchange',onHashChange);removeEventListener('storage',onStorage)};
 },[]);
 useEffect(()=>{if(toast){const timer=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(timer)}},[toast]);

 const go=(id:Page)=>{
  const parent=pages.find(p=>p.id===id)?.parent;
  if(parent)setExpanded(prev=>({...prev,[parent]:true}));
  location.hash=id;setPage(id);setPaymentId('');setMobile(false);setError('');
 };
 const save:Save=async(path,method,body,message)=>{
  if(saving.current||!currentData.current)return false;
  saving.current=true;setBusy(true);setError('');
  try{
   const base=withExamples(readLocalPayments(currentData.current));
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
 const ledger=preview?.data??data;
 const role=preview?.role??(data.permissions??defaultRoles()).find(r=>r.id==='admin')!;
 const canOpen=(id:Page)=>!applicationPages.includes(id)?!preview:role.menus.includes(applicationPages.indexOf(id));
 const ledgerView={...ledger,payments:visiblePayments(ledger,role)};
 const topPages=pages.filter(p=>!p.parent&&(!preview||p.id==='payment_center'));
 const previewSave:Save=async(path,method,body)=>{
  if(!preview)return false;
  try{
   const next=applyPaymentChange(preview.data,path,method,body as Record<string,any>,new Date().toISOString(),'PREVIEW-'+crypto.randomUUID());
   setPreview({...preview,data:next});setToast('仅预览生效，退出后丢弃');return true;
  }catch(e){setError((e as Error).message);return false}
 };
 const startPreview=(r:Role)=>{
  setPreview({role:r,data:structuredClone(data)});
  go(applicationPages[[1,2,5,3,0,4].find(i=>r.menus.includes(i))!] as Page);
 };
 const exitPreview=()=>{setPreview(null);go('permissions')};
 return <><aside className={mobile?'sidebar shown':'sidebar'}><div className="brand"><div className="brand-icon"><Leaf size={25}/></div><div>YassClean<small>TikTok 经营财务</small></div></div><div className="nav-label">工作空间</div><div className="nav-parent"><Wallet size={22}/>财务</div><nav>{topPages.map(p=>{
  const subs=pages.filter(c=>c.parent===p.id&&canOpen(c.id));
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
        setExpanded(prev=>({...prev,[p.id]:true}));
        if(canOpen(p.id))go(p.id);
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
 <main>{preview&&<div className="notice app-preview"><ShieldCheck size={18}/><strong>正在预览 · {role.name}</strong><span>模拟操作只在本次预览中生效。</span><button onClick={exitPreview}>退出预览</button></div>}
 {!canOpen(page)?<section className="card app-denied">当前角色无此页面权限。{!preview&&<button onClick={()=>go('permissions')}>角色权限</button>}</section>:
 ['create','approvals','expense_summary','categories','permissions'].includes(page)?<>
 {error&&<div role="alert" className="error">{error}<button onClick={()=>setError('')}>关闭</button></div>}
 <Expenses key={preview?'preview-'+role.id:'local'} page={page} role={role} ledger={ledgerView} busy={busy} save={preview?previewSave:save} go={go} preview={startPreview} simulated={!!preview} flash={setToast} paymentId={paymentId}/>
 </>:page==='fbt'?<div className="commerce sf-page"><h1>FBT 操作费用</h1><ProductEstimates refreshToken={refreshToken}/></div>:['shipping','affiliate','commission'].includes(page)?<FinancialFeePage page={page} refreshToken={refreshToken}/>:page==='tiktok_connection'?<TikTokConnection refreshToken={refreshToken}/>:page==='smart_promotion'?<ShopFeePage page={page} refreshToken={refreshToken}/>:page==='bank_connections'?<BankConnections refreshToken={refreshToken}/>:['income','goods'].includes(page)?<TikTokOrderPage page={page} refreshToken={refreshToken}/>:['business','receipt_forecast','shipping','commission','ad_cost','refund_cost'].includes(page)?<ShopOverview page={page} refreshToken={refreshToken}/>:['profit','enterprise','procurement','reimbursement'].includes(page)?<EnterpriseFinance page={page} payments={data} refreshToken={refreshToken}/>:['cashflow','accounts','cashflow_ledger','cashflow_receivables','cashflow_payables'].includes(page)?<CashflowWorkspace page={page} refreshToken={refreshToken}/>:!paymentPages.includes(page)?<FinanceModules payments={data.payments} page={page} refreshToken={refreshToken}/>:<>
  <div className="notice"><ShieldCheck size={17}/><strong>本机演示账簿</strong><span>申报和审批仅保存在当前浏览器；确认付款只登记凭证，不执行银行转账。</span></div>
  <section className="hero payment-heading">
   <div><h1>{currentMeta?.name}</h1>
    <p>查看各付款状态的金额、币种和单据明细。</p>
   </div>
   <div className="actions">
     <button type="button" onClick={async()=>{if(await load())setToast('数据已刷新')}}><RefreshCw size={17}/>刷新数据</button>
     {canOpen('create')&&<button type="button" className="primary" onClick={()=>go('create')}><Plus size={18}/>发起申请</button>}

   </div></section>
  {error&&<div role="alert" className="error">{error}<button onClick={()=>setError('')}>关闭</button></div>}
  {page==='payment_center'&&<PaymentOverview data={ledgerView} canViewRecords={canOpen('approvals')}/>}

 </>}</main><footer><span>YassClean · 财务工作台</span><span><ShieldCheck size={15}/>{page==='bank_connections'?'本机授权查询 · 运行期间保留':'公开演示 · 示例数据'}</span></footer></div>

 {toast&&<div className="toast" role="status"><CircleCheck size={19}/>{toast}</div>}
 </>;
}
createRoot(document.getElementById('root')!).render(<MetricDetailsProvider><App/></MetricDetailsProvider>);
