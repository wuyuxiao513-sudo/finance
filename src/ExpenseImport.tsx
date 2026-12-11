import RecordDetailsButton from './RecordDetails';
import {useEffect,useRef,useState} from 'react';
import {Download,Upload,CheckCircle2,X} from 'lucide-react';
import './expense-import.css';

export type ExpenseRow=Record<string,any>;
async function request(kind:string,action='',init:RequestInit={}){
 const response=await fetch(`/api/expenses/${kind}${action?'/'+action:''}`,{...init,headers:{'X-Expense-Request':'1',...init.headers}});
 if(!response.ok){const body=await response.json().catch(()=>null);throw Error(body?.error||'费用操作失败，请重试。')}
 return response;
}
export function useExpenseRows(page:string,revision:number,refreshToken:number){
 const [state,setState]=useState<{page:string;rows:ExpenseRow[];loading:boolean;error:string}>({page:'',rows:[],loading:false,error:''});
 const enabled=page==='firstmile'||page==='storage';
 useEffect(()=>{
  if(!enabled)return;
  const controller=new AbortController();
  setState({page,rows:[],loading:true,error:''});
  request(page,'',{signal:controller.signal}).then(r=>r.json()).then(data=>{if(!controller.signal.aborted)setState({page,rows:data.rows,loading:false,error:''})}).catch(error=>{if(!controller.signal.aborted)setState({page,rows:[],loading:false,error:error.message})});
  return()=>controller.abort();
 },[page,revision,refreshToken,enabled]);
 return enabled?(state.page===page?state:{page,rows:[],loading:true,error:''}):{page,rows:[],loading:false,error:''};
}
export function expenseModule(kind:string,all:ExpenseRow[],filters:{store:string;start:string;end:string}){
 const rows=all.filter(row=>(!filters.store||row.store===filters.store)&&(!filters.start||row.date>=filters.start)&&(!filters.end||row.date<=filters.end)).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
 const groups=kind==='firstmile'?[['all','整柜费用总额'],['allocated','已分摊'],['pending','待分摊']]:[['all','仓储成本总额'],['rent','海外仓仓租'],['handling','出入库与操作费']];
 return {rows,cards:groups.map(([key,label])=>{const selected=key==='all'?rows:rows.filter(row=>row.category===key);return {key,label,amount:(selected.reduce((sum,row)=>sum+Math.round(Number(row.amount)*100),0)/100).toFixed(2),count:selected.length,hint:'手动上传费用 · 人民币'}})};
}
export default function ExpenseImport({kind,onSaved}:{kind:string;onSaved:()=>void}){
 const input=useRef<HTMLInputElement>(null),alive=useRef(true);
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[success,setSuccess]=useState('');
 const [preview,setPreview]=useState<{file:File;rows:ExpenseRow[];total:string}|null>(null);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 const run=async(label:string,work:()=>Promise<void>)=>{setBusy(label);setError('');setSuccess('');try{await work()}catch(e){if(alive.current)setError(e instanceof Error?e.message:'操作失败，请重试。')}finally{if(alive.current)setBusy('')}};
 const download=()=>run('下载中',async()=>{
  const response=await request(kind,'template'),url=URL.createObjectURL(await response.blob());
  const a=document.createElement('a');a.href=url;a.download=`${kind==='firstmile'?'头程整柜物流费用':'仓储成本'}上传模板.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 const upload=(file?:File)=>{
  setPreview(null);if(!file)return;
  void run('校验中',async()=>{
   if(!/\.xlsx$/i.test(file.name))throw Error('请选择 .xlsx 文件；旧版 .xls 请先另存为 .xlsx。');
   if(file.size>5*1024*1024)throw Error('文件不能超过 5 MB。');
   const data=await (await request(kind,'preview',{method:'POST',body:file})).json();
   if(alive.current)setPreview({file,rows:data.rows,total:data.total});
  });
 };
 const save=()=>{if(!preview)return;void run('保存中',async()=>{
  const data=await (await request(kind,'import',{method:'POST',body:preview.file})).json();
  if(alive.current){setPreview(null);setSuccess(`已保存 ${data.count} 条费用，相同费用单号已更新。`);onSaved()}
 })};
 return <section className="card expense-upload" aria-label="Excel 费用上传">
  <div className="expense-upload-head"><div><strong>手动上传费用</strong><p>下载模板 → 在“费用数据”表填写 → 上传预览 → 确认保存</p></div><div className="actions"><button type="button" disabled={!!busy} onClick={download}><Download size={16}/>下载上传模板</button><button type="button" disabled={!!busy} onClick={()=>input.current?.click()}><Upload size={16}/>{busy||'上传 Excel'}</button><input ref={input} type="file" accept=".xlsx" aria-label="上传费用 Excel" hidden disabled={!!busy} onChange={e=>{upload(e.target.files?.[0]);e.target.value=''}}/></div></div>
  <p className="expense-help">金额单位为人民币元；支持 .xlsx，最多 5 MB / 5000 行。同一模块相同费用单号更新，不重复计费。首次导入后仅展示上传记录，不与示例费用合并。</p>
  {error&&<div className="error expense-errors" role="alert">{error}</div>}
  {success&&<div className="expense-success" role="status"><CheckCircle2 size={17}/>{success}</div>}
  {preview&&<div className="expense-preview"><div className="expense-preview-head"><strong>{preview.file.name} · {preview.rows.length} 条 · 合计 ¥{Number(preview.total).toLocaleString('zh-CN',{minimumFractionDigits:2})}</strong><button type="button" aria-label="取消上传预览" disabled={!!busy} onClick={()=>setPreview(null)}><X size={16}/></button></div><p>预览前 10 条；确认后保存全部 {preview.rows.length} 条。已有相同费用单号的记录将被本次数据更新。</p><div className="table-scroll"><table><thead><tr>{['费用单号','计费日期','店铺',kind==='firstmile'?'柜号':'费用类型','金额（元）','状态'].map(label=><th key={label}>{label}</th>)}<th>详情</th></tr></thead><tbody>{preview.rows.slice(0,10).map(row=><tr key={row.id}><td>{row.id}</td><td>{row.date}</td><td>{row.store}</td><td>{kind==='firstmile'?row.container:row.category_label}</td><td>{row.amount}</td><td>{row.status}</td><td><RecordDetailsButton record={row} /></td></tr>)}</tbody></table></div><div className="actions"><button type="button" disabled={!!busy} onClick={()=>setPreview(null)}>取消</button><button type="button" className="primary" disabled={!!busy} onClick={save}>{busy==='保存中'?'保存中…':'确认保存'}</button></div></div>}
 </section>;
}
