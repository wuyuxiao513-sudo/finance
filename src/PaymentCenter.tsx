import RecordDetailsButton from './RecordDetails';
import {useEffect, useRef, useState, type FormEvent, type ReactNode} from 'react';
import {ArrowRight, ChevronRight, CircleCheck, Landmark, Plus, Search} from 'lucide-react';

type History = {action:string; actor:string; time:string; note:string};
type Workflow = {
 store:string; expense:string; invoice_status:string; evidence:string;
 recipient_account:string; recipient_bank:string; limit:string; needs_executive:boolean;
};
export type Payment = {
 id:string; type:string; department:string; applicant:string; project:string;
 supplier_id:number|null; contract_id:number|null; currency:string; amount:string; rate:string;
 cny:string; due:string; purpose:string; notes:string; stage:number; status:string; node:string;
 workflow:Workflow|null; planned_account:string|null; paid_account:string|null;
 receipt:string|null; recognized_at:string|null; paid_at:string|null; updated:string; history:History[];
};
type Supplier = {id:number; name:string; bank:string; account:string; contact:string; phone:string; created:string};
type Contract = {
 id:number; number:string; name:string; supplier_id:number; amount:string; currency:string;
 paid_amount:string; committed_amount:string; remaining_amount:string;
};
type Rate = {currency:string; name:string; rate:string; updated:string};
type Account = {
 id:string; name:string; currency:string; status:string;
 orig_balance:string; reserved_balance:string; available_balance:string;
};
export type PaymentData = {
 production?:boolean;
 payments:Payment[]; suppliers:Supplier[]; contracts:Contract[]; rates:Rate[]; types:string[];
 stores:string[]; expenses:string[]; invoice_statuses:string[]; accounts:Account[];
 reimbursement_limit:string;
};
export type Save = (path:string, method:string, body:unknown, message:string)=>Promise<boolean>;
export const money = (value:string|number, currency='CNY') =>
 new Intl.NumberFormat('zh-CN',{style:'currency',currency}).format(Number(value));

export function Field({label,children,wide=false}:{label:string;children:ReactNode;wide?:boolean}){
 return <label className={wide?'field wide':'field'}><span>{label}</span>{children}</label>;
}

const stages = ['部门审批','财务核资','总经办终审','出纳付款'];
const statuses = ['全部','审批中','待付款','已完成','已驳回'];
const colors:Record<string,string> = {'审批中':'blue','待付款':'amber','已完成':'green','已驳回':'gray'};
function Badge({status}:{status:string}){
 return <span className={'badge '+colors[status]}>• {status}</span>;
}

function eligible(accounts:Account[], currency:string){
 return accounts.filter(account=>account.currency===currency&&account.status==='正常可用');
}

function recommendation(accounts:Account[], currency:string, reimbursement:boolean){
 const choices=eligible(accounts,currency);
 const preferred=currency==='CNY'?(reimbursement?'ACC-ALIPAY-01':'ACC-CMB-3188')
  :currency==='USD'?'ACC-WF-USD':currency==='GBP'?'ACC-PP-GBP':'';
 return choices.find(account=>account.id===preferred)||choices[0];
}

export function today(){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
}

const initialForm=()=>({
 type:'报销',department:'达人运营',applicant:'',store:'',expense:'',invoice_status:'',
 evidence:'',recipient_account:'',supplier_id:'',contract_id:'',currency:'CNY',
 amount:'',due:today(),purpose:'',notes:'',
});

export function PaymentForm({data,busy,save,onCreated}:{data:PaymentData;busy:boolean;save:Save;onCreated:()=>void}){
 const [form,setForm]=useState(initialForm);
 const request=useRef<string|null>(null);
 const set=(patch:Partial<ReturnType<typeof initialForm>>)=>{
  request.current=null;
  setForm(previous=>({...previous,...patch}));
 };
 const reimbursement=form.type==='报销';
 const contract=data.contracts.find(c=>String(c.id)===form.contract_id);
 const supplier=data.suppliers.find(s=>String(s.id)===form.supplier_id);
 const rate=Number(data.rates.find(r=>r.currency===form.currency)?.rate||0);
 const cny=Math.round((Number(form.amount)*rate+Number.EPSILON)*100)/100;
 const needsExecutive=!reimbursement||form.invoice_status==='暂缺发票'||cny>Number(data.reimbursement_limit);
 const overLimit=Boolean(contract&&Number(form.amount)>Number(contract.remaining_amount));
 const account=recommendation(data.accounts,form.currency,reimbursement);
 const input=(key:keyof typeof form, props:React.InputHTMLAttributes<HTMLInputElement>={})=>
  <input {...props} value={form[key]} onChange={event=>set({[key]:event.target.value})}/>;
 const submit=async(event:FormEvent)=>{
  event.preventDefault();
  request.current ??= crypto.randomUUID();
  const ok=await save('payments','POST',{
   ...form, supplier_id:reimbursement?null:Number(form.supplier_id),
   contract_id:reimbursement?null:Number(form.contract_id),request_id:request.current,
  },'申请已提交，进入部门审批');
  if(ok)onCreated();
 };
 return <form className="card payment-form payment-entry" onSubmit={submit}>
  <fieldset disabled={busy} className="payment-fields">
   <legend>申请类型</legend>
   <div className="payment-modes">
    {[['员工报销','报销','员工垫付的寄样、差旅和日常采购'],['对公付款','采购预付款','支付供应商合同、采购单或服务费']].map(([label,value,detail])=>
     <label key={value} className={reimbursement===(value==='报销')?'payment-mode active':'payment-mode'}>
      <input type="radio" name="mode" checked={reimbursement===(value==='报销')}
       onChange={()=>set({type:value,supplier_id:'',contract_id:'',expense:'',invoice_status:'',evidence:'',recipient_account:''})}/>
      <span><strong>{label}</strong><small>{detail}</small></span>
     </label>)}
   </div>
   <div className="form-grid">
    <Field label="申请人">{input('applicant',{required:true,maxLength:80,placeholder:'填写申请人姓名'})}</Field>
    <Field label="部门"><select value={form.department} onChange={e=>set({department:e.target.value})}>
     {['达人运营','供应链','财务','行政','市场营销'].map(t=><option key={t}>{t}</option>)}
    </select></Field>
    <Field label="归属店铺"><select required value={form.store} onChange={e=>set({store:e.target.value})}>
     <option value="">请选择</option>{data.stores.map(t=><option key={t}>{t}</option>)}
    </select></Field>
    {reimbursement?<Field label="费用子科目"><select required value={form.expense} onChange={e=>set({expense:e.target.value})}>
     <option value="">请选择</option>{data.expenses.map(t=><option key={t}>{t}</option>)}
    </select></Field>:<Field label="款项类型"><select value={form.type} onChange={e=>set({type:e.target.value})}>
     {data.types.filter(t=>t!=='报销').map(t=><option key={t}>{t}</option>)}
    </select></Field>}
    {reimbursement?<><Field label="发票状态"><select required value={form.invoice_status} onChange={e=>set({invoice_status:e.target.value})}>
     <option value="">请选择</option>{data.invoice_statuses.map(t=><option key={t}>{t}</option>)}
    </select></Field>
    <Field label="员工收款账户">{input('recipient_account',{required:true,maxLength:160,placeholder:'户名、开户行和账号，或支付宝账号'})}</Field>
    <Field label="发票或凭证说明" wide>{input('evidence',{required:true,maxLength:1000,placeholder:'填写发票号、凭证编号或缺票说明'})}</Field></>:<>
    <Field label="收款供应商"><select required value={form.supplier_id} onChange={e=>set({supplier_id:e.target.value,contract_id:''})}>
     <option value="">请选择</option>{data.suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
    </select></Field>
    <Field label="合同或采购单"><select required value={form.contract_id} onChange={e=>{
     const next=data.contracts.find(c=>String(c.id)===e.target.value);
     set({contract_id:e.target.value,currency:next?.currency||form.currency});
    }}><option value="">请选择</option>{data.contracts.filter(c=>c.supplier_id===supplier?.id).map(c=>
     <option key={c.id} value={c.id}>{c.number} · {c.name}</option>)}</select></Field>
    {supplier&&<div className="wide payment-summary">供应商收款账户　{supplier.bank} · {supplier.account}</div>}
    {contract&&<div className="wide payment-summary">
     <div className="payment-metrics">
      <Metric label="合同总额" value={money(contract.amount,contract.currency)}/>
      <Metric label="已付金额 / 比例" value={money(contract.paid_amount,contract.currency)+' · '+(Number(contract.paid_amount)/Number(contract.amount)*100).toFixed(1)+'%'}/>
      <Metric label="在审及待付占用" value={money(contract.committed_amount,contract.currency)}/>
      <Metric label="剩余可申请" value={money(contract.remaining_amount,contract.currency)}/>
     </div>
    </div>}
    </>}
    <Field label="币种">{contract?<div className="input-like">{contract.currency} · 按合同币种</div>:<select value={form.currency} onChange={e=>set({currency:e.target.value})}>
     {data.rates.map(r=><option key={r.currency}>{r.currency}</option>)}
    </select>}</Field>
    <Field label="申请金额">{input('amount',{required:true,type:'number',min:'0.01',max:'999999999999',step:'0.01',placeholder:'0.00','aria-describedby':overLimit?'payment-limit-error':undefined})}
     {overLimit&&<small id="payment-limit-error" className="payment-warning">金额超过合同剩余可申请额度。</small>}
    </Field>
    <Field label="期望付款日">{input('due',{required:true,type:'date'})}</Field>
    <Field label="建议出款账户"><div className="input-like">{account?.name||'暂无同币种账户'}</div></Field>
    <Field label="用途说明" wide>{input('purpose',{required:true,maxLength:300,placeholder:'填写付款事由'})}</Field>
    <Field label="补充说明" wide><textarea rows={2} maxLength={2000} value={form.notes} onChange={e=>set({notes:e.target.value})}/></Field>
   </div>
  </fieldset>
  <div className="form-footer">
   <div className="payment-route"><strong>折合 {money(cny)}</strong>
    <small>部门 → 财务 → {needsExecutive?'总经办 → ':''}出纳</small></div>
   <div className="actions"><button type="button" disabled={busy} onClick={()=>set(initialForm())}>清空</button>
    <button className="primary" disabled={busy||overLimit}>{busy?'提交中…':'提交审批'}<ArrowRight size={17}/></button>
   </div>
  </div>
 </form>;
}

function Metric({label,value}:{label:string;value:ReactNode}){
 return <div className="payment-metric"><small>{label}</small><strong>{value}</strong></div>;
}

export function ApprovalDesk({data,busy,save,newPayment,initialPaymentId=''}:{data:PaymentData;busy:boolean;save:Save;newPayment:()=>void;initialPaymentId?:string}){
 const [status,setStatus]=useState('全部'),[query,setQuery]=useState(initialPaymentId),[id,setId]=useState(initialPaymentId),[page,setPage]=useState(1);
 const filtered=data.payments.filter(p=>(status==='全部'||p.status===status)&&
  [p.id,p.type,p.purpose,p.applicant,data.suppliers.find(s=>s.id===p.supplier_id)?.name].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 const pageCount=Math.max(1,Math.ceil(filtered.length/10));
 const currentPage=Math.min(page,pageCount);
 const visible=filtered.slice((currentPage-1)*10,currentPage*10);
 const selected=visible.find(p=>p.id===id)||visible[0];
 return <>
  <div className="payment-filters">
   <div className="tabs" aria-label="单据状态">{statuses.map(value=><button key={value} aria-pressed={status===value}
    className={'pill '+(status===value?'selected':'')} onClick={()=>{setStatus(value);setPage(1)}}>
    {value}<b>{data.payments.filter(p=>value==='全部'||p.status===value).length}</b>
   </button>)}</div>
   <div className="search"><Search size={18}/><input aria-label="搜索付款单" value={query}
    onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder="搜索单号、用途或收款方"/></div>
  </div>
  <div className="approval-desk">
   <section className="card approval-list" aria-label="付款单列表">
    <h2>付款单 <small>{filtered.length} 笔</small></h2>
    {visible.map(p=><div key={p.id}><button disabled={busy} className={'approval-list-item '+(selected?.id===p.id?'active':'')}
     aria-pressed={selected?.id===p.id} onClick={()=>setId(p.id)}>
     <span className="approval-list-info"><strong>{p.purpose}</strong><small>{p.applicant} · {p.type}</small><small className="mono">{p.id}</small></span>
     <span className="approval-list-amount"><strong>{money(p.amount,p.currency)}</strong><Badge status={p.status}/></span>
     <ChevronRight size={16}/>
    </button><RecordDetailsButton record={p}/></div>)}
    {!visible.length&&<div className="empty">没有符合条件的单据</div>}
    {pageCount>1&&<div className="pagination approval-pagination">
     <button disabled={busy||currentPage===1} onClick={()=>setPage(currentPage-1)}>上一页</button>
     <span>{currentPage} / {pageCount}</span>
     <button disabled={busy||currentPage>=pageCount} onClick={()=>setPage(currentPage+1)}>下一页</button>
    </div>}
   </section>
   {selected?<ApprovalDetail key={selected.id+':'+(selected.history?.length??0)}
    payment={selected} data={data} busy={busy} save={save}/>:<section className="card empty approval-empty">
    <p>在左侧选择单据查看详情</p><button onClick={newPayment}><Plus size={16}/>新建申请</button>
   </section>}
  </div>
 </>;
}

function ApprovalDetail({payment:p,data,busy,save}:{payment:Payment;data:PaymentData;busy:boolean;save:Save}){
 const pending=p.status==='待付款';
 const active=p.status==='审批中'||pending;
 const canChoose=pending||p.stage===1||(p.stage===2&&!p.planned_account);
 const reimbursement=p.type==='报销';
 const suggested=recommendation(data.accounts,p.currency,reimbursement);
 const [accountId,setAccountId]=useState(p.paid_account||p.planned_account||suggested?.id||'');
 const [note,setNote]=useState(''),[receipt,setReceipt]=useState('');
 const [inline,setInline]=useState('');
 const chosen=data.accounts.find(a=>a.id===accountId);
 const ownReserve=pending&&p.planned_account&&p.planned_account===chosen?.id?Number(p.amount):0;
 const available=chosen?Number(chosen.available_balance)+ownReserve:0;
 const insufficient=active&&chosen&&available<Number(p.amount);
 const needsAccount=active&&p.stage>=1;
 const supplier=data.suppliers.find(s=>s.id===p.supplier_id);
 const contract=data.contracts.find(c=>c.id===p.contract_id);
 const trail=p.history??[];
 const skipExecutive=p.workflow?.needs_executive===false||trail.some(entry=>entry.note.includes('符合小额报销规则'));
 useEffect(()=>{setInline('')},[accountId,note,receipt]);
 const action=async(kind:'approve'|'reject'|'pay'|'return_finance')=>{
  if(kind==='reject'&&!note.trim()){setInline('请填写驳回原因');return}
  if(kind==='return_finance'&&!note.trim()){setInline('请填写退回财务的原因');return}
  if(kind==='pay'&&!receipt.trim()){setInline('请填写银行回单号或电子钱包流水号');return}
  await save(`payments/${p.id}/action`,'POST',{
   action:kind,expected_stage:p.stage,expected_status:p.status,expected_revision:trail.length,account_id:accountId||null,note,receipt,
  },{reject:'单据已驳回',pay:'付款已登记，待付款已核销',approve:'审批已通过',return_finance:'单据已退回财务核资'}[kind]);
 };
 return <section className="card approval-detail" aria-label="付款单详情">
  <div className="approval-head">
   <div><div className="approval-meta"><span className="mono">{p.id}</span><Badge status={p.status}/></div>
    <h2>{p.purpose}</h2><small>{p.type} · {p.node}</small>
   </div>
   <div className="approval-total"><strong>{money(p.amount,p.currency)}</strong>{p.currency!=='CNY'&&<small>折合 {money(p.cny)} · 汇率 {Number(p.rate)}</small>}</div>
  </div>
  <ol className="approval-stages">
   {stages.map((stage,i)=>{
    const skipped=i===2&&skipExecutive;
    const state=skipped?'按规则跳过':i===p.stage&&p.status==='已驳回'?'已驳回'
     :i<p.stage||(i===3&&p.status==='已完成')?'已完成':i===p.stage?'当前节点':'待处理';
    return <li key={stage} data-state={state}><strong>{stage}</strong><small>{state}</small></li>;
   })}
  </ol>
  <div className="payment-metrics approval-facts">
   <Metric label="申请人 / 部门" value={p.applicant+' · '+p.department}/>
   <Metric label="归属店铺" value={p.workflow?.store||'历史单据未登记'}/>
   <Metric label="期望付款日" value={p.due}/>
   <Metric label="收款人" value={reimbursement?p.applicant:supplier?.name||'历史单据未登记'}/>
   <Metric label="收款账户" value={[p.workflow?.recipient_bank,p.workflow?.recipient_account||supplier?.account].filter(Boolean).join(' · ')||'历史单据未登记'}/>
   {reimbursement?<><Metric label="费用子科目" value={p.workflow?.expense||'历史单据未登记'}/>
    <Metric label="发票 / 凭证" value={[p.workflow?.invoice_status,p.workflow?.evidence].filter(Boolean).join(' · ')||'历史单据未登记'}/></>
    :<Metric label="合同 / 采购单" value={contract?contract.number+' · '+contract.name:'历史单据未登记'}/>}
   {p.project&&<Metric label="项目" value={p.project}/>}
   {p.notes&&<Metric label="补充说明" value={p.notes}/>}
   {p.receipt&&<Metric label="回单 / 流水号" value={p.receipt}/>}
  </div>
  <section className="approval-waterline">
   <h3><Landmark size={18}/> 出款账户核验</h3>
   {canChoose&&active?<Field label={pending?'实际出款账户':'拟出款账户'}><select value={accountId} disabled={busy}
    onChange={e=>setAccountId(e.target.value)}><option value="">请选择</option>
    {eligible(data.accounts,p.currency).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
   </select></Field>:<div className="payment-account-label">
    {p.status==='已完成'?'实际出款账户':p.planned_account?'拟出款账户':'建议出款账户'}　{
     p.status==='已完成'&&!p.paid_account?'历史单据未登记':chosen?.name||'暂无同币种账户'}
   </div>}
   {chosen&&(active||Boolean(p.paid_account))&&<div className="payment-metrics">
    <Metric label="账面余额" value={money(chosen.orig_balance,chosen.currency)}/>
    <Metric label="待付占用" value={money(chosen.reserved_balance,chosen.currency)}/>
    <Metric label={ownReserve?'可用于本单（含本单占用）':'可用余额'} value={money(available,chosen.currency)}/>
    {active&&<Metric label="本单金额" value={money(p.amount,p.currency)}/>}
   </div>}
   {pending&&p.planned_account&&p.planned_account!==accountId&&<small>拟出款账户 {data.accounts.find(a=>a.id===p.planned_account)?.name} 的本单占用会在确认付款时释放。</small>}
   {insufficient&&<p className="payment-warning" role="status">该账户可用余额不足。{canChoose?'请选择其他同币种账户。':'可退回财务更换账户后再终审。'}</p>}
  </section>
  {active&&<div className="approval-actions">
   {pending&&<Field label="银行回单号 / 电子钱包流水号"><input required maxLength={160} value={receipt} disabled={busy}
    onChange={e=>setReceipt(e.target.value)} placeholder="填入实际付款凭证编号"/></Field>}
   <Field label={pending?'付款备注 / 驳回原因':'审批意见 / 驳回原因'}><textarea rows={2} value={note} maxLength={1000} disabled={busy}
    onChange={e=>setNote(e.target.value)} placeholder={p.stage===2?'审批通过时可选，退回或驳回时必填':'通过时可选，驳回时必填'}/></Field>
   {inline&&<p role="alert" className="payment-warning">{inline}</p>}
   <div className="actions"><button className="danger" disabled={busy} onClick={()=>action('reject')}>驳回</button>
    {p.stage===2&&<button disabled={busy} onClick={()=>action('return_finance')}>退回财务核资</button>}
    <button className="primary" disabled={busy||(needsAccount&&(!chosen||Boolean(insufficient)))}
     onClick={()=>action(pending?'pay':'approve')}><CircleCheck size={17}/>{busy?'处理中…':pending?'确认付款':p.stage===1?'核资通过':'审批通过'}</button>
   </div>
  </div>}
  <details className="approval-history">
   <summary>审批轨迹 · {trail.length} 条</summary>
   <div className="history">{trail.map((h,i)=><div key={i}><span className="history-dot"/><strong>{h.action}</strong>
    <small>{h.actor} · {h.time.slice(0,19).replace('T',' ')}</small><p>{h.note}</p></div>)}</div>
  </details>
 </section>;
}

export function ApprovalRules({limit,busy,save}:{limit:string;busy:boolean;save:Save}){
 const [value,setValue]=useState(limit);
 return <form className="card payment-form" onSubmit={event=>{
  event.preventDefault();
  void save('payment-policy','PUT',{reimbursement_limit:value},'审批规则已保存');
 }}>
  <div className="form-grid">
   <Field label="常规报销免总经办终审上限（CNY）">
    <input type="number" required min="0" max="999999999999" step="0.01" value={value} onChange={e=>setValue(e.target.value)}/>
   </Field>
   <div className="payment-summary">
    <strong>部门审批 → 财务核资 → 总经办终审 → 出纳付款</strong>
    <p>金额不超过上限且有发票或其他凭证的员工报销，核资通过后直接交给出纳。暂缺发票及对公付款均走总经办终审。</p>
   </div>
  </div>
  <div className="form-footer"><span>新提交的单据使用已保存的规则。</span><button className="primary" disabled={busy}>{busy?'保存中…':'保存审批规则'}</button></div>
 </form>;
}
