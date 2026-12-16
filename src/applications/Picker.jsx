import React,{useState,useEffect,useRef} from 'react'
import {ChevronDown,ChevronRight,Search,Check,ArrowLeft} from 'lucide-react'
export default function Picker({leaves,chain,path,sel,choose}){
 const [open,show]=useState(false),[term,query]=useState(''),[branch,set]=useState([])
 const box=useRef(),panel=useRef(),trigger=useRef()
 const paths=leaves.map(chain)
 const results=leaves.filter(x=>[...chain(x).flatMap(n=>[n.name,n.alias]),path(x)].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
 useEffect(()=>{
  const outside=e=>{if(!box.current.contains(e.target))show(false)}
  document.addEventListener('pointerdown',outside)
  return ()=>document.removeEventListener('pointerdown',outside)
 },[])
 useEffect(()=>{if(panel.current) panel.current.scrollLeft=panel.current.scrollWidth},[branch,open,term])
 function select(x){
   if(!leaves.includes(x)){set(chain(x));return}
   choose(x.id);show(false);trigger.current.focus()
 }
 return <div ref={box} className="picker" onBlur={e=>{if(e.relatedTarget&&!box.current.contains(e.relatedTarget))show(false)}} onKeyDown={e=>{
   if(e.key==='Escape'){show(false);trigger.current.focus()}
   if(e.target.tagName==='INPUT'&&e.key==='Enter'){e.preventDefault();if(term&&results.length===1)select(results[0])}
 }}>
 <button ref={trigger} type="button" className={'trigger '+(sel?'':'muted')} aria-expanded={open} onClick={()=>{set(sel?chain(sel).slice(0,-1):[]);query('');show(!open)}}>{sel?path(sel):'请选择费用类目或输入关键词搜索'}<ChevronDown/></button>
 {open&&<div className="menu">
 <div className="search"><Search/><input autoFocus placeholder="搜索类目、完整路径或别名" value={term} onChange={e=>query(e.target.value)}/></div>
 {term.trim()?<div className="matches">{results.map(x=><button type="button" key={x.id} onClick={()=>select(x)}>{path(x)}</button>)}{!results.length&&<p>未找到匹配类目</p>}</div>:
 <><div className="back">{branch.length>0&&<button type="button" onClick={()=>set(branch.slice(0,-1))}><ArrowLeft/>{branch.at(-1).name}</button>}</div>
 <div ref={panel} className="cols">{[null,...branch].map((n,i)=>{
 const nodes=[...new Set(paths.filter(p=>p[i]&&p.slice(0,i).every((a,j)=>a===branch[j])).map(p=>p[i]))]
 return <div key={n?.id||0}>{nodes.map(x=><button type="button" key={x.id} className={branch[i]===x||x===sel?'on':''} onClick={()=>select(x)}>{x.name}{!leaves.includes(x)?<ChevronRight/>:x===sel?<Check/>:null}</button>)}{!nodes.length&&<p>暂无可选类目</p>}</div>
 })}</div></>}
 </div>}</div>
}
