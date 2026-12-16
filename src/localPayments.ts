import {advanceApplication,newApplication} from './applications/ledger.ts';
type Row=Record<string,any>;
export const PAYMENT_STORAGE_KEY='yassclean.local-payments.v1';
export function readLocalPayments<T>(base:T):T{
 const raw=localStorage.getItem(PAYMENT_STORAGE_KEY);if(!raw)return base;
 const saved=JSON.parse(raw);
 if(saved?.version!==1||!Array.isArray(saved.data?.payments)||!Array.isArray(saved.data?.accounts)||!Array.isArray(saved.data?.contracts))throw new Error('本机申报记录格式无效，请先备份浏览器数据后处理，未覆盖已有记录。');
 return saved.data;
}
const amount=(value:unknown,zero=false)=>{if(!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(String(value)))throw new Error('金额须为有效的非负数，最多两位小数');const n=Math.round(Number(value)*100);if(!Number.isSafeInteger(n)||(!zero&&n<=0))throw new Error('金额超出范围或不大于零');return n};
const fixed=(n:number)=>(n/100).toFixed(2);
const required=(value:unknown,name:string)=>{if(typeof value!=='string'||!value.trim())throw new Error(`请填写${name}`);return value.trim()};
const nodeNames=['部门审批','财务核资','总经办终审','出纳付款'];
export function applyPaymentChange<T>(input:T,path:string,method:string,body:Row,now:string,id:string):T{
 const data:any=structuredClone(input);
 if(path==='application-categories'&&method==='PUT'){
  if(JSON.stringify(data.categories??null)!==JSON.stringify(body.previous))throw Error('类目已变更，请刷新后重试');
  data.categories=structuredClone(body.categories);
 }else if(path==='application-permissions'&&method==='PUT'){
  if(JSON.stringify(data.permissions??null)!==JSON.stringify(body.previous))throw Error('角色权限已变更，请刷新后重试');
  if(!body.permissions.some((r:Row)=>r.id==='admin'&&r.menus.includes(4)))throw Error('请保留系统管理员的角色权限入口');
  data.permissions=structuredClone(body.permissions);
 }else if(path==='applications'&&method==='POST'){
  if(body.request_id&&data.payments.some((p:Row)=>p.request_id===body.request_id))return data;
  if(JSON.stringify(data.categories??null)!==JSON.stringify(body.previous))throw Error('类目已变更，请刷新并重新选择');
  data.payments.unshift(newApplication(data,body,now,id));
 }else if(path==='payments'&&method==='POST'){
  if(body.request_id&&data.payments.some((p:Row)=>p.request_id===body.request_id))return data;
  if(!data.types.includes(body.type))throw new Error('请选择有效款项类型');
  const applicant=required(body.applicant,'申请人'),store=required(body.store,'归属店铺'),purpose=required(body.purpose,'用途说明');
  if(!data.stores.includes(store))throw new Error('请选择有效店铺');
  const minor=amount(body.amount),rate=Number(data.rates.find((r:Row)=>r.currency===body.currency)?.rate);
  if(!Number.isFinite(rate)||rate<=0)throw new Error('缺少有效汇率');
  const cny=Math.round(minor*rate);if(!Number.isSafeInteger(cny))throw new Error('折合金额超出范围');
  const reimbursement=body.type==='报销';let supplier:Row|undefined,contract:Row|undefined;
  if(reimbursement){for(const field of ['expense','invoice_status','evidence','recipient_account'])required(body[field],field==='expense'?'费用子科目':field==='recipient_account'?'收款账户':field==='invoice_status'?'发票状态':'凭证说明');if(!data.expenses.includes(body.expense)||!data.invoice_statuses.includes(body.invoice_status))throw new Error('报销分类或凭证状态无效')}
  else {supplier=data.suppliers.find((s:Row)=>s.id===Number(body.supplier_id));contract=data.contracts.find((c:Row)=>c.id===Number(body.contract_id));if(!supplier||!contract||contract.supplier_id!==supplier.id||contract.currency!==body.currency)throw new Error('供应商、合同和币种不匹配');if(minor>amount(contract.remaining_amount,true))throw new Error('超过合同剩余可申请额度')}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(body.due||''))throw new Error('请选择期望付款日期');
  data.payments.unshift({id,request_id:body.request_id,type:body.type,department:required(body.department,'部门'),applicant,project:'',supplier_id:supplier?.id??null,contract_id:contract?.id??null,currency:body.currency,amount:fixed(minor),rate:String(rate),cny:fixed(cny),due:body.due,purpose,notes:String(body.notes||''),stage:0,status:'审批中',node:nodeNames[0],workflow:{store,expense:reimbursement?body.expense:body.type,invoice_status:body.invoice_status||'',evidence:body.evidence||'',recipient_account:reimbursement?body.recipient_account:supplier?.account,recipient_bank:supplier?.bank||'',limit:data.reimbursement_limit,needs_executive:!reimbursement||body.invoice_status==='暂缺发票'||cny>amount(data.reimbursement_limit,true)},planned_account:null,paid_account:null,receipt:null,recognized_at:null,paid_at:null,updated:now,history:[{action:'提交申请',actor:applicant,time:now,note:'本机申报记录'}]});
 }else if(/^payments\/[^/]+\/action$/.test(path)&&method==='POST'){
  const payment=data.payments.find((p:Row)=>p.id===path.split('/')[1]);if(!payment)throw new Error('单据不存在');
  if(payment.stage!==body.expected_stage||payment.status!==body.expected_status||payment.history.length!==body.expected_revision)throw new Error('单据状态已变化，请刷新后重试');
  if(!['审批中','待付款'].includes(payment.status))throw new Error('单据已经结束，不能重复操作');
  if(payment.application&&body.action==='approve'){
   advanceApplication(payment,now,String(body.note||'').trim());
   return data;
  }
  if(payment.application&&body.action==='return_finance')throw Error('三级审批申请不适用旧流程');
  const old=structuredClone(payment),minor=payment.application&&payment.amount===''&&body.action==='reject'?0:amount(payment.amount),note=String(body.note||'').trim();
  const selected=data.accounts.find((a:Row)=>a.id===(body.account_id||payment.planned_account));
  const checkAccount=()=>{if(!selected||selected.status!=='正常可用'||selected.currency!==payment.currency)throw new Error('请选择正常可用的同币种账户');const own=old.status==='待付款'&&old.planned_account===selected.id?minor:0;if(amount(selected.available_balance,true)+own<minor)throw new Error('账户可用余额不足')};
  if(body.action==='reject'){required(note,'驳回原因');payment.status='已驳回';payment.node='已驳回';payment.recognized_at=null}
  else if(body.action==='return_finance'){if(payment.stage!==2||payment.status!=='审批中')throw new Error('只有总经办终审可退回财务');required(note,'退回原因');payment.stage=1;payment.node=nodeNames[1]}
  else if(body.action==='approve'){
   if(payment.status!=='审批中'||payment.stage>2)throw new Error('当前单据不能审批');
   if(payment.stage>=1){checkAccount();payment.planned_account=selected.id}
   payment.stage=payment.stage===1&&payment.workflow?.needs_executive===false?3:payment.stage+1;
   if(payment.stage===3){payment.status='待付款';payment.recognized_at=now}
   payment.node=nodeNames[payment.stage];
  }else if(body.action==='pay'){
   if(payment.status!=='待付款'||payment.stage!==3)throw new Error('只有已审批的待付款单据可以登记付款');
   checkAccount();required(body.receipt,'付款凭证编号');
   payment.status='已完成';payment.node='付款已登记';payment.paid_account=selected.id;payment.receipt=body.receipt.trim();payment.paid_at=now;payment.recognized_at??=now;
   selected.orig_balance=fixed(amount(selected.orig_balance,true)-minor);
  }else throw new Error('不支持的审批操作');
  if(old.status==='待付款'&&old.planned_account){const account=data.accounts.find((a:Row)=>a.id===old.planned_account);if(account){const left=amount(account.reserved_balance,true)-minor;if(left<0)throw new Error('账户待付占用不足，请先核对账簿');account.reserved_balance=fixed(left)}}
  if(payment.status==='待付款'&&payment.planned_account){const account=data.accounts.find((a:Row)=>a.id===payment.planned_account);account.reserved_balance=fixed(amount(account.reserved_balance,true)+minor)}
  for(const account of data.accounts)account.available_balance=fixed(amount(account.orig_balance,true)-amount(account.reserved_balance,true));
  payment.updated=now;payment.history.push({action:{approve:'审批通过',reject:'驳回',pay:'付款登记',return_finance:'退回财务'}[body.action as string]||body.action,actor:'本机管理员',time:now,note:note||'本机账簿登记，不发起银行转账'});
 }else if(path==='payment-policy'&&method==='PUT'){data.reimbursement_limit=fixed(amount(body.reimbursement_limit,true))}
 else if(path==='suppliers'&&method==='POST'){data.suppliers.push({...body,id:Math.max(0,...data.suppliers.map((r:Row)=>r.id))+1,name:required(body.name,'供应商名称'),created:now.slice(0,10)})}
 else if(path==='contracts'&&method==='POST'){const supplier=data.suppliers.find((s:Row)=>s.id===Number(body.supplier_id));if(!supplier||!data.rates.some((r:Row)=>r.currency===body.currency))throw new Error('供应商或币种无效');if(data.contracts.some((r:Row)=>r.number===body.number))throw new Error('合同编号已存在');data.contracts.push({...body,id:Math.max(0,...data.contracts.map((r:Row)=>r.id))+1,name:required(body.name,'合同名称'),number:required(body.number,'合同编号'),amount:fixed(amount(body.amount)),paid_amount:'0.00',committed_amount:'0.00',remaining_amount:fixed(amount(body.amount))})}
 else if(path.startsWith('rates/')&&method==='PUT'){const currency=path.slice(6),rate=Number(body.rate),record=data.rates.find((r:Row)=>r.currency===currency);if(!record||currency==='CNY'||!Number.isFinite(rate)||rate<=0)throw new Error('参考汇率无效');record.rate=String(rate);record.updated=now}
 else throw new Error('暂不支持此项保存');
 for(const c of data.contracts){const payments=data.payments.filter((p:Row)=>p.contract_id===c.id&&p.status!=='已驳回');const sum=(rows:Row[])=>rows.reduce((n,p)=>n+amount(p.amount),0);const paid=sum(payments.filter((p:Row)=>p.status==='已完成')),committed=sum(payments.filter((p:Row)=>p.status!=='已完成'));c.paid_amount=fixed(paid);c.committed_amount=fixed(committed);c.remaining_amount=fixed(amount(c.amount)-paid-committed)}
 return data;
}
