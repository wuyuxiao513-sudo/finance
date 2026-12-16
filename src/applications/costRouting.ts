type Row=Record<string,any>;
const destinations=[
 [101,'物流费用','firstmile'],[103,'广告费用','marketing'],[106,'公司基础费用','enterprise'],
 [110,'采购费用','procurement'],[112,'其他费用','other']
] as const;
export function destination(p:Row){
 const app=p.application;
 if(!app||p.type==='借款申请'||p.type==='备用金申请')return;
 return (destinations.find(([id])=>app.rootId===id)??destinations.find(([,name])=>app.path?.split(' / ')[0]===name))?.[2];
}
export const submissionDate=(p:Row)=>String(p.submitted_at||p.history?.[0]?.time||p.updated||'').slice(0,10);
export const confirmed=(p:Row)=>p.status==='待付款'||p.status==='已完成';
export function routedRows(payments:Row[],page:string){
 if(!['marketing','firstmile'].includes(page))return [];
 return payments.filter(p=>destination(p)===page&&p.amount!==''&&(confirmed(p)||p.status==='审批中')).map(p=>{
  const store=p.workflow?.store||'未指定店铺';
  const direct=!['未指定店铺','公司公摊','公司公共费用'].includes(store);
  const fields=Object.fromEntries(p.application.details||[]);
  return {id:p.id,source:'申报单自动同步',purpose:p.purpose,store,date:submissionDate(p),amount:p.cny,
   owner:p.applicant,application:p.application,
   ...(page==='firstmile'?{category:'pending',container:fields['柜号']||'—',route:fields['运输路线']||'—',carrier:fields['物流商']||'—',quantity:fields['件数']||'—',status:confirmed(p)?'待分摊 · '+p.status:p.status}:
   {status:p.status,category:direct?'store_ad':'other_ad',category_label:direct?'店铺广告费用':'其他广告费用',channel:p.application.path.split(' / ').at(-1),account:fields['广告账户 ID']||'—'})};
 });
}
export function mergeCostRows<T extends {cards:{key:string;amount:string;count:number;hint:string}[];rows:Row[]}>(base:T,linked:Row[]){
 const ids=new Set(base.rows.map(row=>row.id));
 const extra=linked.filter(r=>r.status!=='审批中'&&!ids.has(r.id));
 if(!extra.length)return base;
 return {...base,rows:[...extra,...base.rows],cards:base.cards.map(card=>{
  const added=extra.filter(r=>card.key==='all'||card.key===r.category);
  if(!added.length)return card;
  const cents=added.reduce((sum,r)=>sum+Math.round(Number(r.amount)*100),Math.round(Number(card.amount)*100));
  return {...card,count:card.count+added.length,amount:(cents/100).toFixed(2),hint:card.hint+' · 含申报 '+added.length+' 笔',prev_amount:undefined,change_pct:undefined,trend_dir:undefined};
 })};
}
