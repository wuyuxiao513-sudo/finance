import {useState} from 'react';
import {Check,Clock3,Search,Inbox,ArrowRight} from 'lucide-react';
import {ApprovalDetail,money,Field,type Payment,type PaymentData,type Save} from '../PaymentCenter';
import RecordDetailsButton from '../RecordDetails';
import {levels,type Role} from './ledger';

type Props={ledger:PaymentData;role:Role;busy:boolean;commit:Save;paymentId:string;create:(()=>void)|null};
const status=(p:Payment)=>p.status==='审批中'?'审批中':p.status==='已驳回'?'已驳回':'已通过';
const label=(p:Payment)=>p.id.startsWith("DEMO-EXP-")?p.purpose:p.application?.path.split(' / ').at(-1)||p.purpose;
const fullDate=(s:string)=>s.slice(0,19).replace('T',' ');
const displayAmount=(p:Payment)=>p.amount===''?'未填金额':money(p.amount,p.currency);
export default function Records({ledger,role,busy,commit,paymentId,create}:Props){
 const [filter,setFilter]=useState('全部'),[query,setQuery]=useState(''),[id,setId]=useState(paymentId);
 const list=ledger.payments.filter(p=>(filter==='全部'||status(p)===filter)&&
  [p.id,p.type,p.applicant,p.purpose,p.currency,p.amount,p.workflow?.store,p.application?.kind,p.application?.path,p.application?.company]
  .join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 const current=list.find(p=>p.id===id)??list[0];
 const allowed=(p:Payment)=>p.status==='审批中'&&role.steps.includes(p.stage);
 return <>
  <div className="payment-filters"><div className="tabs">
   {['全部','审批中','已通过','已驳回'].map(t=><button key={t} className={'pill '+(filter===t?'selected':'')} aria-pressed={filter===t} onClick={()=>setFilter(t)}>{t}<b>{ledger.payments.filter(p=>t==='全部'||status(p)===t).length}</b></button>)}
  </div><div className="search"><Search size={17}/><input placeholder="搜索类目、公司、店铺或金额" value={query} onChange={e=>setQuery(e.target.value)}/></div></div>
  {!current?<section className="card empty"><Inbox/><p>{ledger.payments.length?'没有找到相关申请':'暂无审批记录'}</p>{create&&<button onClick={create}>发起申请<ArrowRight/></button>}</section>:
  <div className="approval-desk">
   <section className="card approval-list"><h2>申请单 <small>{list.length} 笔</small></h2>
    {list.map(p=><div key={p.id} className={'request-row '+(p===current?'active':'')}>
     <button className={'approval-list-item '+(p===current?'active':'')} aria-pressed={p===current} onClick={()=>setId(p.id)}>
      <span className="approval-list-info"><strong>{label(p)}</strong><small>{p.application?.company||p.applicant} · {p.workflow?.store||'未指定店铺'}</small></span>
      <span className="approval-list-amount">{displayAmount(p)}<span className={'badge '+(p.status==='审批中'?'blue':p.status==='已驳回'?'gray':p.status==='待付款'?'amber':'green')}>{p.application&&p.status==='审批中'?levels[p.stage]+'中':p.status==='待付款'?'已通过 · 待付款':p.status}</span></span>
     </button><RecordDetailsButton record={p}/>
    </div>)}
   </section>
   {current.application?<RequestDetail key={current.id+'-'+current.stage+'-'+current.status} p={current} {...{role,ledger,busy,commit}} allowed={allowed(current)}/>:
    <ApprovalDetail key={current.id} payment={current} data={ledger} busy={busy||!(current.status==='待付款'?role.id==='admin':allowed(current))} save={commit}/>}
  </div>}
 </>
}

function RequestDetail({p,role,ledger,busy,commit,allowed}:Pick<Props,'role'|'ledger'|'busy'|'commit'>&{p:Payment;allowed:boolean}){
 const app=p.application!;
 const [note,setNote]=useState(''),[receipt,setReceipt]=useState(''),[account,setAccount]=useState('');
 const pending=p.status==='待付款',canPay=['admin','cashier'].includes(role.id);
 const accounts=ledger.accounts.filter(a=>a.currency===p.currency&&a.status==='正常可用');
 const chosen=accounts.find(a=>a.id===account);
 async function act(action:'approve'|'reject'|'pay'){
  if(busy||!(pending?canPay:allowed))return;
  await commit('payments/'+p.id+'/action','POST',{action,expected_stage:p.stage,expected_status:p.status,expected_revision:p.history.length,note,account_id:account,receipt},
   action==='pay'?'已登记付款':action==='reject'?'申请已驳回':p.stage===2&&p.amount?'三级审批已通过，待财务核验':'审批已通过');
 }
 return <section className="card approval-detail">
  <div className="approval-head"><div><small>{app.kind} · {app.company}</small><h2>{app.path}</h2><small>{p.workflow?.store} · {fullDate(p.history[0].time)}</small></div>
   <div className="approval-total"><strong>{displayAmount(p)}</strong><small>{p.amount?p.currency+' · 折合 '+money(p.cny):'仅审批，不计入付款与成本'}</small></div></div>
  <div className="request-facts">{app.details.map(([key,value],i)=><div key={i}><span>{key}</span><b>{value||'—'}</b></div>)}</div>
  <h3>三级审批</h3>
  {app.flow.map((actor,i)=><div key={i} className={'flow-line '+(i===p.stage?'current':'')}>
   {i<p.stage?<Check size={17}/>:<Clock3 size={17}/>}<span>{levels[i]} · {actor}</span>
   <small>{i<p.stage?'已通过':p.status==='已驳回'?i===p.stage?'已驳回':'已终止':i===p.stage?'待审批':'等待上一级'}</small>
  </div>)}
  {pending&&<p className="payment-summary">三级已通过 · 待财务核验。确认付款仅登记本机回单，不执行银行转账。</p>}
  {p.status==='已完成'&&<p className="payment-summary">付款已登记 · 回单号 {p.receipt}</p>}
  {p.status==='审批中'&&!allowed&&<p>当前角色无此级审批权限</p>}
  {(allowed||pending&&canPay)&&<div className="approval-actions">
   {pending&&<>
    <Field label="实际出款账户"><select value={account} onChange={e=>setAccount(e.target.value)}><option value="">请选择同币种账户</option>{accounts.map(a=><option value={a.id} key={a.id}>{a.name} · 可用 {money(a.available_balance,a.currency)}</option>)}</select></Field>
    {!accounts.length&&<p className="payment-warning">暂无可用的 {p.currency} 账户。</p>}
    {chosen&&Number(chosen.available_balance)<Number(p.amount)&&<p className="payment-warning">账户可用余额不足</p>}
    <Field label="银行回单号或电子钱包流水号"><input value={receipt} onChange={e=>setReceipt(e.target.value)}/></Field>
   </>}
   <Field label={pending?'付款备注 / 驳回原因':'审批意见 / 驳回原因'}><textarea placeholder="驳回时必填" value={note} onChange={e=>setNote(e.target.value)}/></Field>
   <div className="actions"><button className="danger" disabled={busy||!note.trim()} onClick={()=>act('reject')}>驳回</button>
    <button className="primary" disabled={busy||pending&&(!receipt.trim()||!chosen||Number(chosen.available_balance)<Number(p.amount))} onClick={()=>act(pending?'pay':'approve')}>{pending?'确认付款':app.flow[p.stage]+' · 审批通过'}<ArrowRight size={16}/></button></div>
  </div>}
  <details className="approval-history"><summary>审批轨迹 · {p.history.length} 条</summary>
   <div className="history">{p.history.map((h,i)=><div key={i}><strong>{h.action}</strong><small>{h.actor} · {fullDate(h.time)}</small><p>{h.note}</p></div>)}</div>
  </details>
 </section>
}
