import {useState} from 'react';
import {Landmark,Smartphone,Globe,Megaphone,GitMerge,LayoutGrid} from 'lucide-react';
import './cashflow.css';

export type FlowNode={
 id:string;
 stage:number;
 name:string;
 sub:string;
 badge:string;
 amount:string;
 metric_label:string;
 orig_currency:string;
 orig_balance:string;
 period_in:string;
 period_out:string;
};

export type FlowLink={
 source:string;
 source_label:string;
 target:string;
 target_label:string;
 category:'inflow'|'transfer'|'outflow'|string;
 category_label:string;
 channel:string;
 amount:string;
 count:number;
};

export type FlowGraph={nodes:FlowNode[];links:FlowLink[]};

export type AccountRow={
 id:string;
 node_id:string;
 name:string;
 account_no:string;
 bank_name:string;
 category:string;
 category_label:string;
 group:string;
 group_label:string;
 currency:string;
 fx_rate:string;
 orig_balance:string;
 reserved_balance?:string;
 available_balance?:string;
 amount:string;
 period_in?:string;
 period_out?:string;
 store:string;
 owner:string;
 purpose:string;
 status:string;
};

export type RunwayPoint={date:string;event:string;delta:string;balance:string};
export type AccountAlert={id:string;name:string;currency:string;balance:string;reserved:string;forecast:string;incoming:string;remaining:string;shortfall:string};
export type TraceStep={step:string;detail:string;time:string};

export const CURRENCY_NAMES:Record<string,string>={
 CNY:'人民币',
 USD:'美金',
 BRL:'雷亚尔',
 GBP:'英镑',
 EUR:'欧元',
};

const fmtCny=(v:unknown)=>new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY'}).format(Number(v||0));
export const fmtOrig=(v:unknown,curr='CNY')=>{
 const c=/^[A-Z]{3}$/.test(curr)?curr:'CNY';
 return new Intl.NumberFormat('zh-CN',{style:'currency',currency:c}).format(Number(v||0));
};

export function ensureFxAccounts<T extends Record<string,any>>(rawAccounts:T[]):T[]{
 const mapped=rawAccounts.map(a=>
  a.id==='ACC-TT-ESCROW'
   ?{...a,name:'PayPal 企业美金钱包',account_no:'demo-account-1@example.com',bank_name:'PayPal Business 商业外币钱包',currency:'USD',fx_rate:'7.12',orig_balance:'5200.00',amount:'37024.00',group:'reserved_pool',group_label:'外币电子钱包',category:'pool',category_label:'外币电子钱包',purpose:'外币收付钱包 · 支付海外达人样品佣金与零星外币支出',status:'正常可用'}
   :a.id==='ACC-ADS-POOL'&&String(a.name||'').includes('预存')
    ?{...a,name:'Airwallex 广告外币钱包',account_no:'AWX-USD-****2048',bank_name:'Airwallex 空中云汇外币电子钱包',group:'reserved_pool',group_label:'外币电子钱包',category:'pool',category_label:'外币电子钱包',status:'正常可用'}
    :a
 );
 const hasBrl=mapped.some(a=>(a.group==='fx_account'||a.category==='cross_border')&&a.currency==='BRL');
 const hasEur=mapped.some(a=>(a.group==='fx_account'||a.category==='cross_border')&&a.currency==='EUR');
 if(hasBrl&&hasEur)return mapped;
 const out:T[]=[];
 for(const a of mapped){
  out.push(a);
  if(a.id==='ACC-WF-USD'&&!hasBrl){
   out.push({
    id:'ACC-PY-BRL',
    node_id:'py_brl',
    name:'派安盈 Payoneer 雷亚尔户',
    account_no:'PYO-BRL-****3392',
    bank_name:'Banco do Brasil (Payoneer)',
    category:'cross_border',
    category_label:'跨境外币收款户',
    group:'fx_account',
    group_label:'跨境外币收款户',
    currency:'BRL',
    fx_rate:'1.25',
    orig_balance:'18400.00',
    amount:'23000.00',
    period_in:'31250.00',
    period_out:'15000.00',
    store:'全部店铺共用',
    owner:'陈悦',
    purpose:'拉美收款主户 · 接收巴西站点雷亚尔（BRL）本土结算回款与跨境结汇',
    status:'正常可用',
    date:'2026-11-09',
   } as unknown as T);
  }
  if(a.id==='ACC-PP-GBP'&&!hasEur){
   out.push({
    id:'ACC-LL-EUR',
    node_id:'ll_eur',
    name:'连连国际 LianLian 欧元户',
    account_no:'LLP-EUR-****7706',
    bank_name:'Deutsche Bank AG (LianLian)',
    category:'cross_border',
    category_label:'跨境外币收款户',
    group:'fx_account',
    group_label:'跨境外币收款户',
    currency:'EUR',
    fx_rate:'7.75',
    orig_balance:'4600.00',
    amount:'35650.00',
    period_in:'49600.00',
    period_out:'23250.00',
    store:'全部店铺共用',
    owner:'陈悦',
    purpose:'欧区收款主户 · 接收欧洲站点欧元（EUR）结算回款，定期结汇归集入公户',
    status:'正常可用',
    date:'2026-11-09',
   } as unknown as T);
  }
 }
 return out;
}
const fmtShortWan=(v:unknown)=>{
 const n=Number(v||0);
 return Math.abs(n)>=10000?`¥${(n/10000).toFixed(2)}万`:fmtCny(n);
};

// Fixed coordinates inside 860x360 SVG for Sankey nodes
const SANKEY_BOX:Record<string,{x:number;y:number;w:number;h:number;stroke:string;fill:string}>={
 tt_us:{x:14,y:48,w:126,h:64,stroke:'#169454',fill:'#eaf7ef'},
 tt_uk:{x:14,y:198,w:126,h:58,stroke:'#169454',fill:'#eaf7ef'},
 wf_usd:{x:236,y:48,w:132,h:68,stroke:'#0284c7',fill:'#eaf4fc'},
 pp_gbp:{x:236,y:196,w:132,h:60,stroke:'#0284c7',fill:'#eaf4fc'},
 cmb_cny:{x:466,y:20,w:142,h:48,stroke:'#169454',fill:'#eaf7ef'},
 icbc_cny:{x:466,y:76,w:142,h:46,stroke:'#169454',fill:'#eaf7ef'},
 alipay_cny:{x:466,y:130,w:142,h:48,stroke:'#0284c7',fill:'#e8f6fc'},
 wechat_cny:{x:466,y:186,w:142,h:46,stroke:'#0284c7',fill:'#e8f6fc'},
 ads_wallet:{x:466,y:240,w:142,h:46,stroke:'#6366f1',fill:'#eef0fe'},
 paypal_usd:{x:466,y:294,w:142,h:46,stroke:'#6366f1',fill:'#eef0fe'},
 out_po:{x:706,y:38,w:140,h:56,stroke:'#d97706',fill:'#fef6e7'},
 out_hr:{x:706,y:112,w:140,h:52,stroke:'#d97706',fill:'#fef6e7'},
 out_reim:{x:706,y:184,w:140,h:54,stroke:'#d97706',fill:'#fef6e7'},
 out_ads:{x:706,y:258,w:140,h:52,stroke:'#d97706',fill:'#fef6e7'},
};

export function CashflowTrajectoryCard({
 graph,
 selectedNode,
 onSelectNode,
}:{
 graph?:FlowGraph;
 selectedNode:string|null;
 onSelectNode:(id:string|null)=>void;
}){
 const [viewMode,setViewMode]=useState<'b'|'a'>('b');
 const [hoverText,setHoverText]=useState('');

 if(!graph)return null;

 const connected=new Set<string>();
 if(selectedNode){
  connected.add(selectedNode);
  graph.links.forEach(l=>{
   if(l.source===selectedNode)connected.add(l.target);
   if(l.target===selectedNode)connected.add(l.source);
  });
 }

 const maxLink=Math.max(1,...graph.links.map(l=>Number(l.amount||0)));
 const selectedMeta=selectedNode?graph.nodes.find(n=>n.id===selectedNode):null;

 return (
  <section className="card cf-section-card" aria-label="企业资金流通轨迹看板">
   <div className="cf-head">
    <div>
     <h3>资金流通全链路轨迹</h3>
     <p>平台结算回款 ➔ 跨境外币收款户 ➔ 结汇入银行卡 / 充值支付宝与微信钱包 ➔ 各项经营支出</p>
    </div>
    <div className="cf-head-controls">
     <div className="cf-legend">
      <span><i className="cf-dot inflow"/>经营回款流入</span>
      <span><i className="cf-dot transfer"/>结汇 / 支付宝·钱包内转</span>
      <span><i className="cf-dot outflow"/>对外经营流出</span>
     </div>
     <div className="cf-mode-switch" role="group" aria-label="轨迹展示方案切换">
      <button
       type="button"
       aria-pressed={viewMode==='b'}
       className={'cf-mode-btn '+(viewMode==='b'?'active':'')}
       onClick={()=>setViewMode('b')}
      >
       <GitMerge size={14}/>方案 B · 桑基流体图
      </button>
      <button
       type="button"
       aria-pressed={viewMode==='a'}
       className={'cf-mode-btn '+(viewMode==='a'?'active':'')}
       onClick={()=>setViewMode('a')}
      >
       <LayoutGrid size={14}/>方案 A · 四段式节点看板
      </button>
     </div>
    </div>
   </div>

   <div className="cf-readout-bar">
    <span>
     {hoverText?(
      <strong>{hoverText}</strong>
     ):selectedMeta?(
      <>当前已聚焦账户节点：<strong>{selectedMeta.name}</strong>（{selectedMeta.metric_label} {fmtCny(selectedMeta.amount)} · 下方明细已同步筛选关联流水）</>
     ):viewMode==='b'?(
      '鼠标悬停色带可查看链路金额与笔数；点击任意节点可联动筛选下方流水明细'
     ):(
      '点击任意阶段账户卡片，可高亮查看上下游资金来去向并联动筛选下方流水'
     )}
    </span>
    {selectedNode&&(
     <button type="button" className="cf-clear-btn" onClick={()=>onSelectNode(null)}>
      清除节点筛选
     </button>
    )}
   </div>

   {viewMode==='a'?(
    <div className="cf-stage-grid">
     {[
      [1,'① 平台回款源头','➔'],
      [2,'② 跨境外币收款户','➔'],
      [3,'③ 银行卡 & 支付宝/钱包','➔'],
      [4,'④ 实际流出用途',''],
     ].map(([st,label,arrow])=>{
      const stageNodes=graph.nodes.filter(n=>n.stage===st);
      return (
       <div key={String(st)} className="cf-stage-col">
        <div className="cf-stage-title">
         <span>{label}</span>
         {arrow&&<span>{arrow}</span>}
        </div>
        {stageNodes.map(n=>{
         const isSel=selectedNode===n.id;
         const isHit=!selectedNode||connected.has(n.id);
         const accent=n.id.includes('alipay')||n.id.includes('wechat')||n.id==='ads_wallet'
          ?'wallet-accent'
          :n.stage===2
           ?'fx-accent'
           :n.stage===4
            ?'out-accent'
            :'bank-accent';
         return (
          <button
           type="button"
           key={n.id}
           className={`cf-node-card ${accent} ${isSel?'selected':selectedNode?(isHit?'highlighted':'dimmed'):''}`}
           onClick={()=>onSelectNode(isSel?null:n.id)}
          >
           <div className="cf-node-top">
            <span>{n.name}</span>
            <span className="cf-node-badge">{n.badge}</span>
           </div>
           <strong className="cf-node-amt">{fmtCny(n.amount)}</strong>
           <div className="cf-node-meta">
            <span>{n.sub}</span>
            <span>{n.stage===1?`回款 ${fmtShortWan(n.period_out)}`:n.stage===4?`支出 ${fmtShortWan(n.period_in)}`:`+${fmtShortWan(n.period_in)} / -${fmtShortWan(n.period_out)}`}</span>
           </div>
          </button>
         );
        })}
       </div>
      );
     })}
    </div>
   ):(
    <div className="cf-sankey-wrap">
     <svg viewBox="0 0 860 342" className="cf-sankey-svg" onMouseLeave={()=>setHoverText('')}>
      <text x="16" y="20" fontSize="12" fontWeight="600" fill="#5b7665">① 平台结算回款源</text>
      <text x="238" y="20" fontSize="12" fontWeight="600" fill="#5b7665">② 跨境外币收款户</text>
      <text x="466" y="20" fontSize="12" fontWeight="600" fill="#5b7665">③ 国内银行卡 / 支付宝 / 钱包</text>
      <text x="706" y="20" fontSize="12" fontWeight="600" fill="#5b7665">④ 对外经营支出用途</text>

      {graph.links.map(l=>{
       const sb=SANKEY_BOX[l.source];
       const tb=SANKEY_BOX[l.target];
       if(!sb||!tb)return null;
       const amt=Number(l.amount||0);
       if(amt<=0)return null;
       const sw=Math.max(4,Math.min(34,(amt/maxLink)*32));
       const stroke=l.category==='inflow'?'#169454':l.category==='transfer'?'#0284c7':'#d97706';
       const isSameCol=sb.x===tb.x;
       const sy=sb.y+sb.h/2;
       const ty=tb.y+tb.h/2;
       const d=isSameCol
        ?`M ${sb.x+sb.w},${sy} C ${sb.x+sb.w+48},${sy+10} ${tb.x+tb.w+48},${ty-10} ${tb.x+tb.w},${ty}`
        :`M ${sb.x+sb.w},${sy} C ${(sb.x+sb.w+tb.x)/2},${sy} ${(sb.x+sb.w+tb.x)/2},${ty} ${tb.x},${ty}`;
       const dimmed=selectedNode&&l.source!==selectedNode&&l.target!==selectedNode;
       const desc=`${l.source_label} ➔ ${l.target_label}：${fmtCny(l.amount)}（${l.category_label} · ${l.count} 笔 · ${l.channel}）`;
       return (
        <path
         key={`${l.source}-${l.target}-${l.category}`}
         d={d}
         fill="none"
         stroke={stroke}
         strokeWidth={sw}
         strokeOpacity={dimmed?0.1:0.42}
         className="cf-sankey-ribbon"
         onMouseEnter={()=>setHoverText(desc)}
         onClick={()=>onSelectNode(selectedNode===l.source?null:l.source)}
        />
       );
      })}

      {graph.nodes.map(n=>{
       const box=SANKEY_BOX[n.id];
       if(!box)return null;
       const isSel=selectedNode===n.id;
       const dimmed=Boolean(selectedNode&&!connected.has(n.id));
       return (
        <g
         key={n.id}
         className="cf-sankey-node"
         style={{opacity:dimmed?0.28:1}}
         onClick={()=>onSelectNode(isSel?null:n.id)}
         onMouseEnter={()=>setHoverText(`${n.name}：${n.metric_label} ${fmtCny(n.amount)}（期间流入 ${fmtCny(n.period_in)} / 流出 ${fmtCny(n.period_out)}）`)}
        >
         <rect
          x={box.x}
          y={box.y}
          width={box.w}
          height={box.h}
          rx="8"
          fill={box.fill}
          stroke={isSel?'#0f6e3b':box.stroke}
          strokeWidth={isSel?2.5:1.2}
         />
         <text x={box.x+10} y={box.y+21} fontSize="12" fontWeight="600" fill="#1e3f2d">{n.name}</text>
         <text x={box.x+10} y={box.y+39} fontSize="11.5" fill="#4f6d5b">
          {n.orig_currency!=='CNY'?`${fmtOrig(n.orig_balance,n.orig_currency)}`:fmtShortWan(n.amount)}
         </text>
        </g>
       );
      })}
     </svg>
    </div>
   )}
  </section>
 );
}

export function AccountMatrixSection({
 accounts,
 selectedNode,
 onSelectNode,
 onOpenDetail,
}:{
 accounts?:AccountRow[];
 selectedNode:string|null;
 onSelectNode:(id:string|null)=>void;
 onOpenDetail?:(r:AccountRow)=>void;
}){
 if(!accounts?.length)return null;
 const normAccounts=ensureFxAccounts(accounts);
 const groups=[
  {key:'bank',title:'国内银行公户（CNY）',icon:Landmark},
  {key:'rmb_wallet',title:'人民币电子钱包（支付宝 / 微信）',icon:Smartphone},
  {key:'fx_account',title:'跨境外币收款户（美金 USD / 雷亚尔 BRL / 英镑 GBP / 欧元 EUR）',icon:Globe},
  {key:'reserved_pool',title:'外币电子钱包（PayPal / Airwallex）',icon:Megaphone},
 ];

 return (
  <div className="cf-acc-groups" aria-label="企业银行卡与钱包矩阵">
   {groups.map(g=>{
    const items=normAccounts.filter(a=>a.group===g.key||(g.key==='fx_account'&&a.category==='cross_border'));
    if(!items.length)return null;
    const sum=items.reduce((acc,r)=>acc+Number(r.amount||0),0);
    const Icon=g.icon;
    return (
     <div key={g.key} className="cf-acc-group-box">
      <div className="cf-acc-group-head">
       <span className="cf-acc-group-title"><Icon size={17}/>{g.title}</span>
       <span className="cf-acc-group-sum">合计 {fmtCny(sum)}</span>
      </div>
      <div className="cf-acc-cards-pair">
       {items.map(acc=>{
        const isSel=selectedNode===acc.node_id;
        const currLabel=CURRENCY_NAMES[acc.currency]?`${CURRENCY_NAMES[acc.currency]} · ${acc.currency}`:acc.currency;
        return (
         <button
          type="button"
          key={acc.id}
          className={'cf-acc-card '+(isSel?'selected':'')}
          onClick={()=>{
           if(onOpenDetail){onOpenDetail(acc);}
           else{onSelectNode(isSel?null:acc.node_id);}
          }}
         >
          <div className="cf-acc-card-top">
           <strong>{acc.name}</strong>
           <span className={'cf-curr-tag '+(acc.currency!=='CNY'?'fx':acc.group==='rmb_wallet'?'wallet':'')}>
            {currLabel}
           </span>
          </div>
          <span className="cf-acc-no">{acc.account_no} · {acc.bank_name}</span>
          <strong className="cf-acc-bal">{fmtCny(acc.amount)}</strong>
          <span className="cf-acc-orig">
           {acc.currency!=='CNY'
            ?`原币余额 ${fmtOrig(acc.orig_balance,acc.currency)} · 汇率 ${acc.fx_rate}`
            :acc.purpose.split('·')[0]}
          </span>
          {acc.available_balance!==undefined&&<span className="cf-acc-orig">
           可用 {fmtOrig(acc.available_balance,acc.currency)} · 待付占用 {fmtOrig(acc.reserved_balance,acc.currency)}
          </span>}
          <div className="cf-acc-io">
           <span className="cf-in">流入 +{fmtShortWan(acc.period_in)}</span>
           <span className="cf-out">流出 -{fmtShortWan(acc.period_out)}</span>
          </div>
         </button>
        );
       })}
      </div>
     </div>
    );
   })}
  </div>
 );
}

export function CashflowRunwaySection({runway,alerts=[]}:{runway?:RunwayPoint[];alerts?:AccountAlert[]}){
 if(!runway?.length)return null;
 const maxBal=Math.max(1,...runway.map(r=>Number(r.balance||0)));

 return (
  <div className="cf-runway-grid">
   <section className="card cf-section-card" style={{marginBottom:0}}>
    <div className="cf-head" style={{marginBottom:8}}>
     <div>
      <h3>未来 14 天可用现金水位推演</h3>
      <p>以人民币折算 · 账面余额 + 预计回款 − 到期支出</p>
     </div>
    </div>
    <div className="cf-runway-bars">
     {runway.map(pt=>{
      const bal=Number(pt.balance||0);
      const delta=Number(pt.delta||0);
      const pct=Math.max(18,Math.round((bal/maxBal)*100));
      return (
       <div key={pt.date} className="cf-runway-col" title={`${pt.date} ${pt.event}：预计可用 ${fmtCny(bal)}`}>
        <span className="cf-runway-val">{fmtShortWan(bal)}</span>
        <div className="cf-runway-bar-track">
         <div className={'cf-runway-bar-fill '+(delta<0?'dip':'')} style={{height:`${pct}%`}}/>
        </div>
        <span className="cf-runway-date">{pt.date.slice(5)}</span>
        <span className="cf-runway-evt">{pt.event}</span>
       </div>
      );
     })}
    </div>
   </section>

   <section className="card cf-section-card" style={{marginBottom:0}}>
    <div className="cf-head" style={{marginBottom:10}}>
     <div>
      <h3>分账户余额充足度预警</h3>
      <p>按公司账户原币测算，包含逾期待付和未来 14 天收支</p>
     </div>
    </div>
    <div className="cf-alert-list">
     {alerts.map(account=>{
      const short=Number(account.shortfall)>0;
      const amount=(value:string)=>fmtOrig(value,account.currency);
      return <div key={account.id} className={'cf-alert-item '+(short?'warn':'')}>
       <div className="cf-alert-top"><span>{account.name}</span>
        <span className={'badge '+(short?'amber':'green')}>{short?'预计余额不足':'资金充足'}</span>
       </div>
       <p>{account.currency} · 账面 {amount(account.balance)} · 已占用 {amount(account.reserved)} · 预计回款 {amount(account.incoming)} ·
        其他待付 {amount(account.forecast)} · {short?'期间最大缺口':'预计期末剩余'} {amount(short?account.shortfall:account.remaining)}</p>
      </div>;
     })}
     {!alerts.length&&<p>暂无已分配账户的待付或预计支出。</p>}
    </div>
   </section>
  </div>
 );
}

export function TraceStepsPanel({steps}:{steps?:TraceStep[]}){
 if(!Array.isArray(steps)||!steps.length)return null;
 return (
  <div className="cf-trace-box">
   <h4>资金流通全链路轨迹溯源</h4>
   <div className="cf-trace-steps">
    {steps.map((s,idx)=>(
     <div key={idx} className="cf-trace-step">
      <span className="cf-trace-num">{idx+1}</span>
      <strong>{s.step}</strong>
      <p>{s.detail}</p>
      <small>{s.time}</small>
     </div>
    ))}
   </div>
  </div>
 );
}
