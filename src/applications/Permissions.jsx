import React,{useState} from 'react'
import {ShieldCheck,Plus,Eye,Settings2} from 'lucide-react'

const levels=['一级审批','二级审批','三级审批']
const menuOrder=[1,2,5,3,0,4]
export default function Permissions({list,save,preview,pages,firms,flash}){
 const [edit,set]=useState(null)
 function toggle(key,v){
  const enabled=edit[key].includes(v)
  const next={...edit,[key]:enabled?edit[key].filter(x=>x!==v):[...edit[key],v]}
  if(key==='menus'&&v===2&&enabled)next.steps=[]
  if(key==='steps'&&!enabled&&!next.menus.includes(2))next.menus=[...next.menus,2]
  set(next)
 }
 async function submit(){
  const name=edit.name.trim()
  if(!name||list.some(r=>r.id!==edit.id&&r.name===name))return flash('请填写不重复的角色名称')
  if(!edit.companies.length||!edit.menus.length)return flash('请至少选择一个公司和一个页面')
  const role={...edit,name}
  if(!await save(list.some(r=>r.id===role.id)?list.map(r=>r.id===role.id?role:r):[...list,role]))return
  set(null)
 }
 function checks(key,items,label){
  return items.map(v=><label key={v} className="inline"><input type="checkbox" checked={edit[key].includes(v)} disabled={edit.id==='admin'&&key==='menus'&&v===4} onChange={()=>toggle(key,v)}/>{label(v)}</label>)
 }
 const editor=edit&&<div className="roleEdit">
 <label>角色名称<input aria-label="角色名称" value={edit.name} placeholder="输入角色名称" onChange={e=>set({...edit,name:e.target.value})}/></label>
 <fieldset><legend>可用页面</legend>{checks('menus',menuOrder,i=>pages[i])}</fieldset>
 <fieldset><legend>审批操作</legend>{checks('steps',[0,1,2],i=>levels[i])}<small>不勾选时只能查看。勾选审批操作会同时开启审批记录。</small></fieldset>
 <fieldset><legend>公司范围</legend>{checks('companies',firms,c=>c)}<small>适用于发起申请、审批记录、费用汇总和付款总览。类目管理和角色权限为全局设置。</small></fieldset>
 <div className="bar"><span/><button onClick={()=>set(null)}>取消</button><button className="primary" onClick={submit}>保存权限</button></div>
 </div>
 return <section className="permissions card">
 <div className="bar"><h3><ShieldCheck/>角色列表 <small>{list.length}</small></h3><span/><button className="primary" disabled={!!edit} onClick={()=>set({id:String(Date.now()),name:'',menus:[1,2],steps:[],companies:[firms[0]]})}><Plus/>新增角色</button></div>
 <p>预览可模拟提交和审批，退出后丢弃模拟操作。当前为本地演示，尚未关联员工账号。</p>
 {edit&&!list.some(r=>r.id===edit.id)&&editor}
 <div className="roleRow heading"><div>角色名称</div><div>可用页面</div><div>审批操作</div><div>公司范围</div><div>操作</div></div>
 {list.map(r=><React.Fragment key={r.id}>
 <div className={'roleRow '+(edit?.id===r.id?'editing':'')}>
 <b>{r.name}</b><div>{menuOrder.filter(i=>r.menus.includes(i)).map(i=>pages[i]).join('、')}</div>
 <div>{levels.filter((_,i)=>r.steps.includes(i)).join('、')||'无'}</div>
 <div>{r.companies.length===firms.length?'全部公司':r.companies.join('、')}</div>
 <div className="bar"><button className="plain" disabled={!!edit} onClick={()=>preview(r)}><Eye/>预览</button><button className="plain" disabled={!!edit} onClick={()=>set(r)}><Settings2/>配置</button></div>
 </div>{edit?.id===r.id&&editor}</React.Fragment>)}
 </section>
}
