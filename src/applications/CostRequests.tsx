import {money} from '../PaymentCenter';
export default function CostRequests({rows,title}:{rows:Record<string,any>[];title:string}){
 const pending=rows.filter(r=>r.status==='审批中').length;
 return <section className="card ef-ledger" style={{margin:'18px 0'}}>
  <div className="table-toolbar"><div><h3>{title}</h3><small>{rows.length} 笔 · 审批中 {pending} 笔，暂不计入成本</small></div></div>
  <div className="table-scroll"><table><thead><tr>{['申请日期','费用类目','用途','归属店铺','申请人','金额（人民币）','状态','操作'].map(t=><th key={t}>{t}</th>)}</tr></thead>
  <tbody>{rows.map(r=><tr key={r.id}><td>{r.date}</td><td>{r.application.path}</td><td>{r.purpose}</td><td>{r.store}</td><td>{r.applicant||r.owner}</td><td>{money(r.amount)}</td><td>{r.status}</td>
   <td><button onClick={()=>{location.hash='approvals?payment='+encodeURIComponent(r.id)}}>查看申报</button></td></tr>)}</tbody></table></div>
  {!rows.length&&<p className="empty">当前范围暂无{title}</p>}
 </section>
}
