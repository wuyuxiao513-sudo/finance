import React,{useState} from 'react'
import {BarChart3,ChevronDown,RotateCcw} from 'lucide-react'
import DateRangeFilter from '../DateRangeFilter'
import {submissionDate} from '../enterpriseMetrics'
import {money} from '../PaymentCenter'
import './summary.css'

const dimensions={'费用类目':o=>o.path.split(' / ')[0],'公司':o=>o.co,'店铺':o=>o.store,'申请类型':o=>o.kind,'币种':o=>o.currency}
const sum=rows=>rows.reduce((s,o)=>s+Math.round(Number(o.cny)*100),0)
const yuan=rows=>money(String(sum(rows)/100))
const approved=o=>['已完成','待付款','已通过'].includes(o.status)
const label=o=>o.status==='已完成'?(o.type==='报销'?'已报销':'已付款'):o.status
export default function Overview({ledger,menu,go,simulated}){
 const [filter,set]=useState({}),[dim,group]=useState('费用类目'),[focus,pick]=useState(''),[expanded,expand]=useState(null)
 const rows=ledger.payments.map(p=>{
  const co=p.application?.company||'历史单据'
  return {...p,date:submissionDate(p),co,store:co+' · '+(p.workflow?.store||'未指定店铺'),
   path:p.application?.path||p.workflow?.expense||p.type,kind:p.application?.kind||(p.type==='报销'?'费用报销':p.type)}
 }).sort((a,b)=>b.date.localeCompare(a.date))
 const scoped=rows.filter(o=>(!filter.start||o.date>=filter.start)&&(!filter.end||o.date<=filter.end)&&
  ['co','store','kind'].every(k=>!filter[k]||o[k]===filter[k]))
 const filtered=scoped.filter(o=>
  (!filter.status||(filter.status==='已通过'?approved(o):filter.status==='金额未填'?o.amount==='':label(o)===filter.status)))
 const valid=scoped.filter(o=>o.status!=='已驳回')
 const selected=filter.status==='已驳回'?filtered:filtered.filter(o=>o.status!=='已驳回')
 const by=dimensions[dim],groups=new Map()
 for(const row of selected){const k=by(row);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(row)}
 const sorted=[...groups].sort((a,b)=>sum(b[1])-sum(a[1]))
 const shown=groups.get(focus)||selected
 const update=patch=>{set(patch);pick('');expand(null)}
 const reset=()=>update({})
 function dropdown(k,title,options){
  return <select aria-label={title} value={filter[k]||''} onChange={e=>update({...filter,...(k==='co'?{store:''}:{}),[k]:e.target.value})}><option value="">{title}</option>{[...new Set(options)].map(v=><option key={v}>{v}</option>)}</select>
 }
 const reimbursements=valid.filter(o=>o.type==='报销'&&o.amount!=='')
 return <div className="expense-report">
  <section className="card er-filters">
   <DateRangeFilter start={filter.start||''} end={filter.end||''} onChange={({start,end})=>update({...filter,start,end})}/>
   {dropdown('co','全部公司',rows.map(o=>o.co))}
   {dropdown('store','全部店铺',rows.filter(o=>!filter.co||filter.co===o.co).map(o=>o.store))}
   {dropdown('kind','全部申请类型',rows.map(o=>o.kind))}
   {dropdown('status','全部状态',['审批中','已通过','待付款','已报销','已付款','已驳回','金额未填'])}
   <button onClick={reset}><RotateCcw/>重置</button>
  </section>
  <div className="er-totals">
   {[['申请总额',valid],['审批中',valid.filter(o=>o.status==='审批中')],['已通过',valid.filter(approved)],['金额未填',valid.filter(o=>o.amount==='')]].map(([title,items])=>
    <button className="card" key={title} onClick={()=>update({...filter,status:title==='申请总额'||filter.status===title?'':title})}>
     {title}<strong>{title==='金额未填'?items.length+' 笔':yuan(items)}</strong><small>{title==='金额未填'?'仅计入笔数':items.length+' 笔申请'}</small>
    </button>)}
  </div>
  <div className="notice er-link"><strong>报销成本</strong>
   {['已报销','待付款','审批中'].map(status=><button key={status} onClick={()=>update({...filter,kind:'费用报销',status})}>{status} {yuan(reimbursements.filter(o=>label(o)===status))}</button>)}
   {!simulated&&<a href="#reimbursement">查看报销成本总览 →</a>}
  </div>
  <p>状态筛选仅影响下方分布和明细。已驳回不计入汇总。采购费用单独统计，其余报销通过后按费用类目计入公司成本。标注“示例”的单据参与统计。</p>
  {!selected.length?<section className="card empty"><p>暂无匹配申请</p><button onClick={reset}>清空筛选</button>{menu.includes(1)&&<button onClick={()=>go(1)}>发起申请</button>}</section>:
  <div className="er-grid">
   <section className="card"><div className="bar"><h3><BarChart3/>金额分布</h3><span/><select aria-label="汇总维度" value={dim} onChange={e=>{group(e.target.value);pick('')}}>{Object.keys(dimensions).map(v=><option key={v}>{v}</option>)}</select></div>
    {sorted.map(([name,items])=><button key={name} className="er-bucket" aria-pressed={focus===name} onClick={()=>pick(focus===name?'':name)}>
     <div className="bar">{name}<span/>{yuan(items)}</div>
     <div className="er-track"><div style={{width:(sum(items)/(sum(selected)||1)*100)+'%'}}/></div>
     <small>{items.length} 笔{dim==='币种'?' · 原币 '+money(String(items.reduce((s,o)=>s+Math.round(Number(o.amount)*100),0)/100),name):''}</small>
    </button>)}
   </section>
   <section className="card"><div className="bar"><h3>{focus||'申请明细'}<small>{shown.length} 笔</small></h3><span/>{focus&&<button onClick={()=>pick('')}>查看全部</button>}</div>
    {shown.map(o=><div className="er-item" key={o.id}><button aria-expanded={expanded===o.id} onClick={()=>expand(expanded===o.id?null:o.id)}>
     <div>{o.purpose||o.path}<small>{o.store} · {o.kind} · {o.date}</small></div>
     <span>{label(o)}</span>
     <div>{o.amount?yuan([o]):'未填金额'}<small>{o.amount&&o.currency+' '+o.amount}</small></div><ChevronDown/></button>
     {expanded===o.id&&<div className="er-more">{o.path} · {o.applicant}<p>{o.application?.flow.join(' → ')} · {o.node}</p>
      {o.application?.details.map(([k,v],i)=><p key={i}>{k}　{v||'—'}</p>)}
      {menu.includes(2)&&<a href={'#approvals?payment='+encodeURIComponent(o.id)}>查看审批记录 →</a>}</div>}
    </div>)}
   </section>
  </div>}
 </div>
}
