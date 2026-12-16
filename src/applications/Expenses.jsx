import Overview from './Overview'
import React,{useState as state,useRef} from 'react'
import {ArrowDown,ArrowRight,ArrowUp,Eye,FileText,Folder,Plus,ReceiptText,Save,Search,Settings2,Trash2,ChevronRight} from 'lucide-react'
import Permissions from './Permissions'
import Picker from './Picker'
import {Summary,Upload} from './Desk'
import {firms,defaultRoles,applicationPages,fallbackRates} from './ledger'
import Records from './Records'
import './applications.css'
const people=['林主管','陈主管','周总监','王总监','李总','张总'],roles=['直属主管','部门负责人','总经理'],types=['文本','下拉选择','数字','日期','附件','多选','长文本']
const demoShops=Object.fromEntries(firms.map(co=>[co,[1,2,3].map(n=>co[0]+' 示例店铺 '+n)]))
const field=(name='',type='文本',opts='',must=false)=>({name,type,opts,must})
const make=(id,p,name,fields=[],alias='')=>({id,p,name,fields,alias,companies:firms,flow:[people[0],people[2],people[4]],active:true})
const proof=field('支付凭证','附件'),country=field('投放国家','下拉选择','巴西，西班牙，英国，美国')
const seed=[
 make(101,0,'物流费用'),
 make(102,101,'头程费用'),
 make(103,0,'广告费用'),
 make(104,103,'tiktok',[country,field('广告账户 ID'),field('消耗截图','附件'),proof],'TikTok Ads，TK广告，TT广告'),
 make(105,103,'其他平台'),
 make(106,0,'公司基础费用'),
 make(107,106,'房租'),
 make(108,106,'企业税务'),
 make(109,106,'办公用品',[field('采购内容','长文本'),proof]),
 make(110,0,'采购费用'),
 make(111,110,'量产预付款'),
 make(112,0,'其他费用')
]

const options=s=>s.split(/[,，\n]/).map(x=>x.trim()).filter(Boolean)
const pages=['类目管理','发起申请','审批记录','付款总览','角色权限','费用汇总']
const draftKey='yassclean.payment-application-draft.v1'
const defaultFlow=make(0,0,'').flow
function loadDraft(){
 try{return JSON.parse(localStorage.getItem(draftKey)||'{}')||{}}catch{return {}}
}
export default function Expenses({page:route,role,ledger,save:commit,preview,simulated,go:navigate,busy,flash,paymentId}){
 const page=applicationPages.indexOf(route),menu=role.menus,permitted=role.companies
 const cats=ledger.categories||seed
 const [draft]=state(()=>simulated?{}:loadDraft())
 const [d,D]=state(cats[1]||cats[0]),[q,Q]=state(''),[fold,F]=state([])
 const [co,C]=state(permitted.includes(draft.co)?draft.co:permitted[0])
 const [shop,setShop]=state(draft.co===co?draft.shop||'':'')
 const [id,I]=state(draft.co===co?draft.id:null),[kind,K]=state(draft.kind||'费用报销')
 const [values,V]=state(draft.schema===JSON.stringify(cats.find(c=>c.id===id)?.fields)?draft.values||{}:{})
 const [cur,U]=state(draft.cur||'CNY'),[amt,A]=state(draft.co===co?draft.amt||'':''),[note,N]=state(draft.co===co?draft.note||'':'')
 const [revision,bump]=state(0),request=useRef(crypto.randomUUID())
 const rates={...fallbackRates,...Object.fromEntries(ledger.rates.map(r=>[r.currency,Number(r.rate)]))}
 const shopOptions=[...new Set([...ledger.stores,...(demoShops[co]||[]),...ledger.payments.filter(p=>p.application?.company===co).map(p=>p.workflow?.store).filter(s=>s&&s!=='未指定店铺')])]
 const get=i=>cats.find(x=>x.id===i),kids=i=>cats.filter(x=>x.p===i),chain=x=>x?[...chain(get(x.p)),x]:[]
 const path=x=>chain(x).map(n=>n.name).join(' / '),match=x=>(path(x)+' '+x.alias).toLowerCase().includes(q.trim().toLowerCase())
 const available=x=>chain(x).every(n=>n.active&&n.companies.includes(co))
 const leaves=cats.filter(x=>!kids(x.id).length&&available(x)),sel=leaves.find(x=>x.id===id)
 const dirty=JSON.stringify(d)!==JSON.stringify(get(d.id))
 function go(i){if(menu.includes(i))navigate(applicationPages[i])}
 function reset(){setShop('');I(null);V({});N('');A('');U('CNY');bump(n=>n+1);request.current=crypto.randomUUID()}
 function saveDraft(){
  try{localStorage.setItem(draftKey,JSON.stringify({co,shop,id,cur,amt,kind,values,note,schema:JSON.stringify(sel?.fields)}));flash('草稿已保存到本机，附件需重新选择')}
  catch{flash('保存草稿失败，请检查浏览器存储空间')}
 }
 function move(i,j){const fields=d.fields.slice();[fields[i],fields[j]]=[fields[j],fields[i]];patch({fields})}
 function edit(x){if(dirty&&!confirm('放弃尚未保存的类目修改？'))return;D(x);F(fold.filter(i=>!chain(x).some(n=>n.id===i)))}
function add(p){if(p&&!kids(p).length&&!confirm('添加子类后，员工将只能选择子类。新子类会复制当前表单，继续吗？'))return
edit({...make(Date.now(),p,''),...p&&{companies:get(p).companies,flow:get(p).flow,fields:get(p).fields}})}
const patch=o=>D({...d,...o}),change=(i,o)=>patch({fields:d.fields.map((f,j)=>j===i?{...f,...o}:f)})
async function save(preview){
const x={...d,name:d.name.trim()},leaf=!kids(d.id).length
if(!x.name||kids(x.p).some(n=>n.id!==x.id&&n.name===x.name))return flash('请填写同级中唯一的类目名称')
if(leaf&&new Set(x.fields.map(f=>f.name.trim())).size!==x.fields.length)return flash('字段名称不能重复')
if(!x.companies.length||new Set(x.flow).size<3)return flash('请选择公司，三级审批人需各不相同')
if(leaf&&x.fields.some(f=>!f.name.trim()||(['下拉选择','多选'].includes(f.type)&&!options(f.opts).length)))return flash('请补全字段名称和可选项')
if(!await commit('application-categories','PUT',{previous:ledger.categories??null,categories:get(x.id)?cats.map(n=>n.id===x.id?x:n):[...cats,x]},'类目已保存'))return;D(x);Q('');if(preview||chain(sel).some(n=>n.id===x.id))reset()
const company=permitted.find(c=>chain(x).every(n=>n.active&&n.companies.includes(c)))
if(preview&&company&&menu.includes(1)){C(company);I(x.id);go(1)}else flash(company?'配置已保存':'已保存，当前路径未启用或无共同适用公司')
}
function row(x,l=0){const branch=kids(x.id).length>0,closed=fold.includes(x.id)
return <React.Fragment key={x.id}><div className={'row '+(x.id===d.id?'on':'')} style={{paddingLeft:8+16*l}}><button className="plain" aria-label="展开或折叠" onClick={()=>branch?F(closed?fold.filter(i=>i!==x.id):[...fold,x.id]):edit(x)}>{branch?<ChevronRight style={{transform:closed?'':'rotate(90deg)'}}/>:<FileText/>}</button><button className="plain grow" onClick={()=>edit(x)}>{branch&&<Folder/>}{x.name}{!x.active&&' · 停用'}</button><button className="plain" title="新增子类" onClick={()=>add(x.id)}><Plus/></button></div>{!closed&&kids(x.id).map(c=>row(c,l+1))}</React.Fragment>}
const select=(values,v,fn)=><select value={v} onChange={e=>fn(e.target.value)}>{values.map(a=><option key={a}>{a}</option>)}</select>

 async function submit(e){
  e.preventDefault()
  if(!menu.includes(1)||!permitted.includes(co)||busy)return
  if(id&&!sel)return flash('此类目已停用或不适用于当前公司，请重新选择')
  const fd=new FormData(e.currentTarget)
  const details=(sel?.fields||[]).map((f,i)=>[f.name,fd.getAll('f'+i).map(v=>typeof v==='string'?v:v.name).join('、')])
  if(sel?.fields.some((f,i)=>f.must&&!details[i][1].trim()))return flash('请补全所有必填项')
  if(note.trim())details.push(['用途说明',note.trim()])
  if(fd.get('extra')?.name)details.push(['费用凭证',fd.get('extra').name])
  const ok=await commit('applications','POST',{request_id:request.current,kind,company:co,store:shop,amount:amt,currency:cur,rootId:chain(sel)[0]?.id,category:sel?path(sel):'未分类',flow:sel?.flow||defaultFlow,details,note,previous:ledger.categories??null,applicant:simulated?role.name:'本机管理员'},'已提交至一级审批')
  if(!ok)return
  if(!simulated)localStorage.removeItem(draftKey)
  reset();Q('');if(menu.includes(2))go(2)
 }
 const descriptions=['维护多级费用类目、申请字段和各级审批人。','选择费用类目，填写明细并核对审批流程。','查看申请明细、审批进度和付款记录。','','配置可用页面、审批级别及公司范围。','按申请日期统计，外币按提交时的汇率折算为人民币。']
 return <div className="yc-applications">
  <section className="hero payment-heading">
   <div><h1>{pages[page]}</h1><p>{descriptions[page]}</p></div>
   <div className="actions">
    {page===1&&!simulated&&<button onClick={saveDraft}><Save/>保存草稿</button>}
    {page===1&&menu.includes(2)&&<button onClick={()=>go(2)}>查看审批记录<ArrowRight/></button>}
    {page===2&&menu.includes(1)&&<button className="primary" onClick={()=>go(1)}><Plus/>发起申请</button>}
    {page===0&&<button className="primary" onClick={()=>add(0)}><Plus/>新增一级类目</button>}
   </div>
  </section>
  {page===5?<Overview ledger={ledger} menu={menu} go={go} simulated={simulated}/>:page===4?<Permissions list={ledger.permissions||defaultRoles()} {...{pages,firms,flash}}
   preview={r=>simulated?flash('请先退出当前预览'):preview(r)}
   save={async permissions=>{const ok=await commit('application-permissions','PUT',{previous:ledger.permissions??null,permissions},'角色权限已保存')
    if(ok&&!simulated){const access=permissions.find(r=>r.id==='admin').companies;if(!access.includes(co)){C(access[0]);reset()}}return ok}}/>
   :page===0?<div className="layout"><section className="card tree"><h3>费用类目 <small>{cats.length}</small></h3><div className="search"><Search/><input placeholder="搜索名称或别名" value={q} onChange={e=>Q(e.target.value)}/></div>{q?cats.filter(match).map(x=><button className="result" key={x.id} onClick={()=>edit(x)}>{path(x)}</button>):kids(0).map(x=>row(x))}</section>
<section className="card"><div className="bar"><h3><Settings2/>{get(d.id)?'编辑类目':'新增类目'}</h3><span/><label className="inline"><input type="checkbox" checked={d.active} onChange={()=>patch({active:!d.active})}/>启用</label></div>
<p>{path(get(d.p))||'一级类目'} {d.p?' / '+(d.name||'新子类'):''}</p>
<div className="grid"><label>类目名称<input value={d.name} onChange={e=>patch({name:e.target.value})}/></label><label>搜索别名<input placeholder="多个别名用逗号分隔" value={d.alias} onChange={e=>patch({alias:e.target.value})}/></label></div>
<div className="bar wrap">适用公司 {firms.map(c=><label className="inline" key={c}><input type="checkbox" checked={d.companies.includes(c)} onChange={e=>patch({companies:e.target.checked?[...d.companies,c]:d.companies.filter(a=>a!==c)})}/>{c}</label>)}</div>
{kids(d.id).length?<><hr/><p>此类目用于分组。表单和审批人请在末级类目设置。</p><button disabled={dirty} onClick={()=>add(d.id)}>＋ 新增子类目</button></>:<>
<hr/><div className="bar"><h3>员工填写内容</h3><span/><button onClick={()=>patch({fields:[...d.fields,field()]})}><Plus/>添加字段</button></div>
{d.fields.map((f,i)=><div className="schema-field" key={i}><div className="sort"><button className="plain" title="上移" disabled={!i} onClick={()=>move(i,i-1)}><ArrowUp/></button><button className="plain" title="下移" disabled={i===d.fields.length-1} onClick={()=>move(i,i+1)}><ArrowDown/></button></div><input aria-label="字段名称" placeholder="字段名称" value={f.name} onChange={e=>change(i,{name:e.target.value})}/>{select(types,f.type,type=>change(i,{type}))}<label className="inline"><input type="checkbox" checked={f.must} onChange={()=>change(i,{must:!f.must})}/>必填</label><button className="plain" aria-label="移除字段" onClick={()=>patch({fields:d.fields.filter((_,j)=>i!==j)})}><Trash2/></button>{['下拉选择','多选'].includes(f.type)&&<input style={{gridColumn:'1/-1'}} placeholder="选项用逗号分隔" value={f.opts} onChange={e=>change(i,{opts:e.target.value})}/>}</div>)}
<hr/><h3>三级审批</h3><div className="grid three">{roles.map((r,i)=><label key={r}>{i+1} · {r}{select(people,d.flow[i],v=>patch({flow:d.flow.map((a,j)=>j===i?v:a)}))}</label>)}</div></>}
<hr/><div className="bar wrap"><small>{dirty?'有未保存的修改':'配置已保存'}</small><span/>{menu.includes(1)&&!kids(d.id).length&&<button onClick={()=>save(true)}><Eye/>保存并预览</button>}<button className="primary" onClick={()=>save(false)}>保存配置</button></div></section></div>:page===1?<div className="apply">
<section className="sheet card">
<h3><FileText/>申请信息</h3>
<div className="grid identity">
<label>申请类型{select(['费用报销','采购申请','付款申请','借款申请','备用金申请'],kind,K)}</label>
<label>所属公司{select(permitted,co,v=>{C(v);reset()})}</label>
<label className="shop">所属店铺
<select value={shop} aria-label="所属店铺" onChange={e=>setShop(e.target.value)}>
<option value="">请选择店铺</option>
{shopOptions.map(name=><option key={name} value={name}>{name}</option>)}
</select></label>
<div className="wide"><div className="label">费用类目</div>
<Picker key={co+JSON.stringify(cats)} {...{leaves,chain,path,sel}} choose={v=>{if(v!==id)V({});I(v)}}/></div>
</div><hr/>
<form onSubmit={submit}>
<h3><ReceiptText/>费用明细</h3>
<div className="grid">
<div className="wide"><div className="label">申请金额（选填）</div><div className="money">{select(Object.keys(rates),cur,U)}<input aria-label="申请金额" placeholder="不填金额时仅走审批" type="number" min=".01" step=".01" value={amt} onChange={e=>A(e.target.value)}/></div></div>
{sel?.fields.map((f,i)=>{
 const name='f'+i,v=values[name]||'',put=x=>V({...values,[name]:x})
 const props={name,required:f.must,value:v,onChange:e=>put(e.target.value)}
 const label=f.name+(f.must?' *':'')
 if(f.type==='附件')return <Upload key={String(sel.id)+name+revision} name={name} title={f.name} must={f.must} onChange={()=>{}}/>
 if(f.type==='多选')return <div key={i}>{label}<div>{options(f.opts).map(x=><label className="inline" key={x}><input type="checkbox" name={name} value={x} checked={v.includes(x)} onChange={e=>put(e.target.checked?[...v,x]:v.filter(a=>a!==x))}/>{x}</label>)}</div></div>
 return <label key={i}>{label}{f.type==='下拉选择'?<select {...props}><option value="">请选择</option>{options(f.opts).map(x=><option key={x}>{x}</option>)}</select>:f.type==='长文本'?<textarea {...props}/>:<input {...props} step={f.type==='数字'?'any':undefined} type={({日期:'date',数字:'number'})[f.type]||'text'}/>}</label>
})}
<label className="wide">用途说明<textarea rows="2" placeholder="简要说明费用用途（选填）" value={note} onChange={e=>N(e.target.value)}/></label>
{<Upload key={co+revision} name="extra" title={sel?.fields.some(f=>f.type==='附件')?'补充凭证':'费用凭证'} onChange={()=>{}}/>}
</div>
<div className="bar foot"><small>{sel?'提交后由'+sel.flow[0]+'审批':'未选类目时按默认流程审批'}</small><span/><button className="primary" disabled={busy}>提交申请<ArrowRight/></button></div></form>
</section>
<Summary defaultFlow={defaultFlow} {...{amt,cur,rates,sel,roles,co,kind}}/></div>:
   <Records key={paymentId} {...{ledger,role,busy,commit,paymentId}} create={menu.includes(1)?()=>go(1):null}/>}
 </div>
}
