import React,{useState,useRef} from 'react'
import {CloudUpload,Paperclip,X} from 'lucide-react'
export function Upload({name,must,title,onChange}){
 const input=useRef(),[file,set]=useState(''),[over,drag]=useState(false)
 function update(){const value=input.current.files[0]?.name||'';set(value);onChange(value)}
 return <div className="wide"><div className="label">{title}{must?' *':'（选填）'}</div>
 <div className={'upload '+(over?'over':'')} onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={()=>drag(false)} onDrop={e=>{
 e.preventDefault();drag(false);if(e.dataTransfer.files.length){const dt=new DataTransfer();dt.items.add(e.dataTransfer.files[0]);input.current.files=dt.files;update()}
 }}>
 <input aria-label={title} type="file" name={name} required={must} ref={input} onChange={update}/>
 {file?<><Paperclip/>{file}<button type="button" aria-label="移除附件" onClick={()=>{input.current.value='';update()}}><X/></button></>:<><CloudUpload/><div><b>点击上传</b> 或拖放文件至此<small>本机仅记录文件名</small></div></>}
 </div></div>
}
export function Summary({defaultFlow,amt,cur,rates,sel,roles,co,kind}){
 return <div className="summary card">
 <div className="ticket payment-summary">

 <div>折合人民币 <small>CNY</small></div>
 <strong>{amt===''?'—':'¥ '+(+amt*rates[cur]).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong>
 <div className="rate">{cur==='CNY'?co+'  ·  '+kind:'参考汇率  1 '+cur+' ≈ '+rates[cur]+' CNY'}</div>
 </div>
 <div className="flow"><h3>审批流程</h3>
 {roles.map((r,i)=><div className="stage" key={r}><i>{sel?sel.flow[i][0]:i+1}</i><div>{sel?sel.flow[i]:defaultFlow[i]}<small>{['一级','二级','三级'][i]}审批{' · '+r}</small></div></div>)}
 {!sel&&<small>未选择类目，使用默认审批流程</small>}</div></div>
}
