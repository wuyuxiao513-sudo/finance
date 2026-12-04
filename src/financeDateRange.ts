type Row=Record<string,any>;
const sum=(rows:Row[],field='amount')=>(rows.reduce((n,r)=>n+Math.round(Number(r[field]||0)*100),0)/100).toFixed(2);
const cleanCard=(card:Row,rows:Row[])=>{const {prev_amount,change_pct,trend_dir,...rest}=card;return {...rest,amount:sum(rows),count:rows.length}};

// Dated flows are filtered; balances and forward funding plans are snapshots.
export function filterFinanceDateRange(report:any,start:string,end:string){
 if(!start&&!end)return report;
 const result=structuredClone(report),mods=result.modules;
 const within=(r:Row)=>typeof r.date==='string'&&(!start||r.date.slice(0,10)>=start)&&(!end||r.date.slice(0,10)<=end);
 const dated=['profit','enterprise','procurement','firstmile','storage','reimbursement','marketing','labor','cashflow_payables','cashflow_receivables','cashflow_ledger','cashflow'];
 for(const key of dated){
  const mod=mods[key];if(!mod)continue;
  mod.rows=(mod.rows||[]).filter(within);
  if(!['profit','cashflow'].includes(key))mod.cards=(mod.cards||[]).map((c:Row)=>cleanCard(c,mod.rows.filter((r:Row)=>c.key==='all'||r.category===c.key||r.group===c.key)));
 }
 const profit=mods.profit;
 if(profit){
  const income=Number(sum(profit.rows,'income')),expenses=Number(sum(mods.enterprise?.rows||[])),net=Number(sum(profit.rows,'profit'))-expenses;
  profit.cards=profit.cards.map((c:Row,i:number)=>({...cleanCard(c,profit.rows),amount:[income,income-net,net][i]?.toFixed(2)||'0.00'}));
  profit.enterprise_cost=expenses.toFixed(2);
 }
 const ledger=mods.cashflow_ledger?.rows||mods.cashflow?.rows||[];
 const graph=(original:any)=>original?{
  nodes:original.nodes.map((n:Row)=>{
   const incoming=sum(ledger.filter((r:Row)=>r.to_id===n.id)),outgoing=sum(ledger.filter((r:Row)=>r.from_id===n.id));
   return {...n,period_in:incoming,period_out:outgoing,...(n.stage===1?{amount:outgoing,orig_balance:outgoing}:n.stage===4?{amount:incoming,orig_balance:incoming}:{})};
  }),
  links:original.links.map((link:Row)=>{const rows=ledger.filter((r:Row)=>r.from_id===link.source&&r.to_id===link.target&&r.category===link.category&&r.channel===link.channel);return {...link,amount:sum(rows),count:rows.length}}).filter((l:Row)=>l.count>0),
 }:undefined;
 if(mods.cashflow_ledger?.flow_graph)mods.cashflow_ledger.flow_graph=graph(mods.cashflow_ledger.flow_graph);
 const updateAccount=(a:Row)=>({...a,period_in:sum(ledger.filter((r:Row)=>r.to_id===(a.node_id||a.id))),period_out:sum(ledger.filter((r:Row)=>r.from_id===(a.node_id||a.id)))});
 if(mods.accounts){mods.accounts.rows=mods.accounts.rows.map(updateAccount);if(mods.accounts.accounts_list)mods.accounts.accounts_list=mods.accounts.accounts_list.map(updateAccount)}
 const cash=mods.cashflow;
 if(cash){
  cash.inflow_total=sum(ledger.filter((r:Row)=>r.category==='inflow'));cash.outflow_total=sum(ledger.filter((r:Row)=>r.category==='outflow'));
  cash.cards=cash.cards.map((c:Row,i:number)=>{const {prev_amount,change_pct,trend_dir,...rest}=c;return i===1?{...rest,amount:(Number(cash.inflow_total)-Number(cash.outflow_total)).toFixed(2),count:ledger.length}:rest});
  if(cash.flow_graph)cash.flow_graph=graph(cash.flow_graph);
  if(cash.accounts_list)cash.accounts_list=cash.accounts_list.map(updateAccount);
  for(const [key,module] of [['receivable','cashflow_receivables'],['payable','cashflow_payables']]){
   if(!cash.fund_overview?.[key])continue;
   const rows:Row[]=mods[module]?.rows||[],currencies=[...new Set(rows.map(r=>r.orig_currency||'CNY'))];
   cash.fund_overview[key]={...cash.fund_overview[key],total_cny:sum(rows),items:currencies.map(currency=>{const group=rows.filter(r=>(r.orig_currency||'CNY')===currency);return {currency,orig:sum(group.map(r=>({...r,original:r.orig_amount??r.amount})),'original'),cny:sum(group),count:group.length}})};
  }
 }
 result.period_meta=null;
 return result;
}
