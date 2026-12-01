import type {ReactNode} from 'react';

export type RefundStage='initiated'|'rejected'|'processing'|'completed';
export type RefundKind='all'|'no_return'|'refund_only'|'partial_refund'|'return_refund';
export type RefundFilter={kind:RefundKind;stage:RefundStage|'all'};

export const REFUND_STAGES=[
 {key:'initiated',label:'已发起',shortLabel:'发起',step:1,pct:25,hint:'买家提交售后，待商家审核'},
 {key:'rejected',label:'已拒绝',shortLabel:'拒绝',step:2,pct:50,hint:'审核驳回或凭证不足关闭'},
 {key:'processing',label:'退款中',shortLabel:'退款中',step:3,pct:75,hint:'平台打款或退货包裹在途'},
 {key:'completed',label:'已完成',shortLabel:'完成',step:4,pct:100,hint:'结算扣回，退款核销完成'},
] as const;

export const ALL_REFUNDS:RefundFilter={kind:'all',stage:'all'};
export const REFUND_LABELS:Record<RefundKind,string>={
 all:'全部退款',
 no_return:'仅退款 / 部分退款',
 refund_only:'仅退款',
 partial_refund:'部分退款',
 return_refund:'退货退款',
};

type RefundMatrixRecord={
 category?:string;
 refund_type?:string;
 stage_key?:string;
 amount?:number|string;
 merchant_deduct?:number|string;
 return_fee?:number|string;
};
type Totals={amount:number;count:number;deduct:number;fee:number};
type Stage=(typeof REFUND_STAGES)[number];
type RefundGroup={kind:Exclude<RefundKind,'all'>;nested?:boolean;hint?:string};

const groups:RefundGroup[]=[
 {kind:'no_return',hint:'扣除商家付费金额（无退货运费）'},
 {kind:'refund_only',nested:true,hint:'全额退款，商品未退回'},
 {kind:'partial_refund',nested:true,hint:'按协商退款金额核算'},
 {kind:'return_refund'},
];

export function matchesRefundType(record:RefundMatrixRecord,kind:RefundKind){
 if(kind==='all')return true;
 if(kind==='no_return'||kind==='return_refund')return record.category===kind;
 return record.category==='no_return'&&record.refund_type===kind;
}

const sum=(records:RefundMatrixRecord[])=>records.reduce<Totals>((totals,record)=>({
 amount:totals.amount+Math.round(Number(record.amount||0)*100),
 count:totals.count+1,
 deduct:totals.deduct+Math.round(Number(record.merchant_deduct||0)*100),
 fee:totals.fee+Math.round(Number(record.return_fee||0)*100),
}),{amount:0,count:0,deduct:0,fee:0});

const share=(amount:number,total:number)=>total?amount/total*100:0;
const percent=(value:number)=>`${value.toFixed(1)}%`;
const barWidth=(value:number)=>`${Math.min(100,Math.max(0,value))}%`;

function AmountBar({stage,value}:{stage:RefundStage;value:number}){
 return <span className="refund-matrix-bar" aria-hidden="true">
  <span className={stage} style={{width:barWidth(value)}}/>
 </span>;
}

function DistributionBar({cells,total}:{cells:Totals[];total:number}){
 return <span className="refund-matrix-bar refund-matrix-distribution" aria-hidden="true">
  {REFUND_STAGES.map((stage,i)=>cells[i].amount>0&&
   <span key={stage.key} className={stage.key} style={{width:barWidth(share(cells[i].amount,total))}}/>)}
 </span>;
}

type MatrixProps={
 records:RefundMatrixRecord[];
 filter:RefundFilter;
 onFilter:(filter:RefundFilter)=>void;
 formatMoney:(value:number)=>string;
};

export default function RefundCostMatrix({records,filter,onFilter,formatMoney}:MatrixProps){
 const money=(cents:number)=>formatMoney(cents/100);
 const stages=REFUND_STAGES.map(stage=>records.filter(record=>record.stage_key===stage.key));
 const stageTotals=stages.map(sum);
 const grandTotal=sum(records);
 const matrix=groups.map(group=>({
  ...group,
  total:sum(records.filter(record=>matchesRefundType(record,group.kind))),
  cells:stages.map(rows=>sum(rows.filter(record=>matchesRefundType(record,group.kind)))),
 }));
 const noReturn=matrix.find(row=>row.kind==='no_return');
 const returnRefund=matrix.find(row=>row.kind==='return_refund');
 const maxCellAmount=Math.max(0,...matrix.flatMap(row=>row.cells.map(cell=>cell.amount)));
 const active=filter.kind!=='all'||filter.stage!=='all';
 const isSelected=(kind:RefundKind,stage:RefundFilter['stage'])=>
  active&&filter.kind===kind&&filter.stage===stage;
 const selectedStage=REFUND_STAGES.find(stage=>stage.key===filter.stage);
 const filterLabel=[REFUND_LABELS[filter.kind],selectedStage?.label].filter(Boolean).join(' · ');

 function cellButton(
  kind:RefundKind,
  stage:RefundFilter['stage'],
  totals:Totals,
  label:string,
  metric:string,
  content:ReactNode,
 ){
  const selected=isSelected(kind,stage);
  return (
   <button
    type="button"
    className={'refund-matrix-cell'+(totals.count===0?' is-empty':'')}
    aria-label={`${label}，${money(totals.amount)}，${totals.count} 笔`}
    aria-pressed={selected}
    aria-controls="refund-cost-details"
    onClick={()=>onFilter(selected?ALL_REFUNDS:{kind,stage})}
   >
    <span className="refund-matrix-metric">
     <strong>{money(totals.amount)}</strong>
     <span className="refund-matrix-badge">{metric}</span>
    </span>
    {content}
   </button>
  );
 }

 function stageCell(row:(typeof matrix)[number],stage:Stage,cell:Totals,index:number){
  const rowShare=share(cell.amount,row.total.amount);
  const heat=cell.amount>0?Math.min(4,Math.ceil(share(cell.amount,maxCellAmount)/25)):0;
  return (
   <td key={stage.key} data-heat={heat}>
    {cellButton(row.kind,stage.key,cell,`${REFUND_LABELS[row.kind]} · ${stage.label}`,`${cell.count} 笔`,<>
     <AmountBar stage={stage.key} value={rowShare}/>
     <span className="refund-matrix-meta">
      <span>行内占比 {percent(rowShare)}</span>
      {row.kind==='return_refund'
       ?<span>含运费 {money(cell.fee)}</span>
       :<span>列占比 {percent(share(cell.amount,stageTotals[index].amount))}</span>}
     </span>
    </>)}
   </td>
  );
 }

 return (
  <section className="card refund-matrix-panel" aria-labelledby="refund-matrix-title">
   <div className="refund-matrix-head">
    <div>
     <h3 id="refund-matrix-title">退款类型 × 退款进度</h3>
     <p>点击矩阵中的金额或合计筛选下方明细</p>
    </div>
    <div className="refund-matrix-legend">
     <span>金额热力</span><span>低</span>
     {[0,1,2,3,4].map(level=><i key={level} data-heat={level} aria-hidden="true"/>)}
     <span>高</span>
    </div>
   </div>

   <div className="refund-matrix-scroll" role="region" aria-labelledby="refund-matrix-title" tabIndex={0}>
    <table className="refund-matrix" aria-labelledby="refund-matrix-title">
     <colgroup>
      <col className="refund-matrix-type-col"/>
      <col span={4}/>
      <col className="refund-matrix-total-col"/>
     </colgroup>
     <thead>
      <tr>
       <th scope="col" className="refund-matrix-axis">
        <span>退款进度 →</span>
        <span>↓ 退款类型</span>
       </th>
       {REFUND_STAGES.map(stage=>(
        <th key={stage.key} scope="col">
         <span className="refund-matrix-stage">
          <span className={`refund-matrix-stage-number ${stage.key}`}>0{stage.step}</span>
          <strong>{stage.label}</strong>
          <span className="refund-matrix-badge">节点 {stage.pct}%</span>
         </span>
         <small>{stage.hint}</small>
         <AmountBar stage={stage.key} value={stage.pct}/>
        </th>
       ))}
       <th scope="col">
        <strong>类型合计与阶段分布</strong>
        <small>按各阶段退款金额占比</small>
        <DistributionBar cells={stageTotals} total={grandTotal.amount}/>
       </th>
      </tr>
     </thead>
     <tbody>
      {matrix.map(row=>(
       <tr key={row.kind} className={row.nested?'refund-matrix-subtype':undefined}>
        <th scope="row">
         <span className="refund-matrix-row-name">
          <strong>{row.nested&&<span aria-hidden="true">↳ </span>}{REFUND_LABELS[row.kind]}</strong>
          <span className="refund-matrix-badge">{row.total.count} 笔</span>
         </span>
         <small>{row.hint??`商家扣款 ${money(row.total.deduct)} + 运费 ${money(row.total.fee)}`}</small>
        </th>
        {REFUND_STAGES.map((stage,i)=>stageCell(row,stage,row.cells[i],i))}
        <td className="refund-matrix-total">
         {cellButton(row.kind,'all',row.total,`${REFUND_LABELS[row.kind]} · 类型合计`,`占总额 ${percent(share(row.total.amount,grandTotal.amount))}`,<>
          <DistributionBar cells={row.cells} total={row.total.amount}/>
          <span className="refund-matrix-meta refund-matrix-breakdown">
           {REFUND_STAGES.map((stage,i)=>(
            <span key={stage.key}>{stage.shortLabel} {percent(share(row.cells[i].amount,row.total.amount))}</span>
           ))}
          </span>
         </>)}
        </td>
       </tr>
      ))}
     </tbody>
     <tfoot>
      <tr>
       <th scope="row">
        <span className="refund-matrix-row-name"><strong>进度阶段合计</strong><span className="refund-matrix-badge">{grandTotal.count} 笔</span></span>
        <small>各阶段金额占总退款成本的比例</small>
       </th>
       {REFUND_STAGES.map((stage,i)=>{
        const totals=stageTotals[i];
        const stageShare=share(totals.amount,grandTotal.amount);
        return (
         <td key={stage.key}>
          {cellButton('all',stage.key,totals,`${stage.label} · 阶段合计`,`${totals.count} 笔 · ${percent(stageShare)}`,<>
           <AmountBar stage={stage.key} value={stageShare}/>
           <span className="refund-matrix-meta refund-matrix-breakdown">
            <span>仅退 / 部分 {money(noReturn?.cells[i].amount??0)}</span>
            <span>退货 {money(returnRefund?.cells[i].amount??0)}</span>
           </span>
          </>)}
         </td>
        );
       })}
       <td className="refund-matrix-grand-total">
        {cellButton('all','all',grandTotal,'退款成本总计',`总计 ${grandTotal.count} 笔`,<>
         <DistributionBar cells={stageTotals} total={grandTotal.amount}/>
         <span className="refund-matrix-meta">商家扣款 {money(grandTotal.deduct)} + 运费 {money(grandTotal.fee)}</span>
        </>)}
       </td>
      </tr>
     </tfoot>
    </table>
   </div>
   {active&&(
    <div className="refund-matrix-filter">
     <span role="status">明细筛选 · <strong>{filterLabel}</strong></span>
     <button type="button" className="text-button" aria-controls="refund-cost-details" onClick={()=>onFilter(ALL_REFUNDS)}>清除筛选</button>
    </div>
   )}
  </section>
 );
}
