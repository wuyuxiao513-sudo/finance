import {readProductEstimates} from './product-estimates-browser.mjs';
import {syncOrderReports} from './order-browser.mjs';
import {collectSmartPages,smartPageSnapshot} from './tiktok-smart.mjs';
// Only report values are persisted. No cookies, tokens or login credentials are read.
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {persistentReportStore} from './tiktok-storage.mjs';
import {openSeller,connectionStatus,refreshSmart,createSyncManager,browserPages,connectPage} from './tiktok-browser.mjs';

export function parseCSV(text) {
 const result=[];let row=[],value='',quoted=false;
 text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++) {
  const c=text[i];
  if(c==='"') {if(quoted&&text[i+1]==='"'){value+='"';i++}else quoted=!quoted}
  else if(c===','&&!quoted){row.push(value);value=''}
  else if((c==='\r'||c==='\n')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(Boolean))result.push(row);row=[];value=''}
  else value+=c;
 }
 if(quoted)throw Error('CSV 引号不完整，请重新导出文件。');
 if(value||row.length)result.push([...row,value]);
 return result;
}
const isoDate=value=>{
 const match=String(value).match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s|$)/);
 const date=match?`${match[3]}-${match[2]}-${match[1]}`:String(value).slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw Error('报表日期无法识别。');
 return date;
};
function cents(value,optional=false) {
 const s=String(value??'').trim();
 if(optional&&!s)return 0;
 if(!/^\d+(\.\d{1,2})?$/.test(s))throw Error('佣金金额缺失或格式无效，请使用平台原始 CSV。');
 const [whole,fraction='']=s.split('.');const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 if(!Number.isSafeInteger(n))throw Error('金额超出范围。');return n;
}
export function importAffiliateCSV(csv,fileName='affiliate_orders.csv') {
 const records=parseCSV(csv),headers=records.shift()?.map(v=>v.trim());
 const required=['订单 ID','SKU ID','货币单位','订单状态','达人用户名','创建时间','佣金结算时间','实际佣金','实际店铺广告佣金付款','预计标准佣金付款','预计店铺广告佣金付款'];
 if(!headers||new Set(headers).size!==headers.length||required.some(h=>!headers.includes(h)))throw Error('请导入 TikTok 联盟订单原始 CSV（中文表头），不要导入普通订单表。');
 if(!records.length||records.length>100000)throw Error('联盟报表须包含 1 至 100000 条明细。');
 const currencies=new Set(),statusMap={'已结算':'settled','待确认':'pending','待结算':'pending','不符合条件':'ineligible'};
 const rows=records.map((values,index)=>{
  if(values.length!==headers.length)throw Error(`第 ${index+2} 行列数不正确。`);
  const r=Object.fromEntries(headers.map((h,i)=>[h,values[i].trim()]));
  const status=statusMap[r['订单状态']],currency=r['货币单位'];
  if(!status)throw Error(`未识别的订单状态：${r['订单状态']}，未覆盖原数据。`);
  if(!/^[A-Z]{3}$/.test(currency)||!/^\d+$/.test(r['订单 ID'])||!/^\d+$/.test(r['SKU ID']))throw Error('币种或订单 / SKU 编号无效。');
  currencies.add(currency);
  const settled=status==='settled',amount=status==='ineligible'?0:cents(r[settled?'实际佣金':'预计标准佣金付款'],true)+cents(r[settled?'实际店铺广告佣金付款':'预计店铺广告佣金付款'],true);
  if(status!=='ineligible'&&!r[settled?'实际佣金':'预计标准佣金付款']&&!r[settled?'实际店铺广告佣金付款':'预计店铺广告佣金付款'])throw Error(`第 ${index+2} 行缺少佣金金额。`);
  return {id:`tiktok-affiliate-${index+2}`,kind:'affiliate',date_basis:'order_date',source_row:index+2,order_id:r['订单 ID'],sku_id:r['SKU ID'],date:isoDate(r['创建时间']),settlement_date:settled?isoDate(r['佣金结算时间']):'',store:'',creator:r['达人用户名']||'未提供',amount:(amount/100).toFixed(2),status,currency};
 });
 if(currencies.size!==1)throw Error('一个报表包含多个币种，请按币种分别导出后导入，不能直接相加。');
 const currency=[...currencies][0],dates=rows.map(r=>r.date).sort();
 const statusCounts=Object.fromEntries(['settled','pending','ineligible'].map(status=>[status,rows.filter(row=>row.status===status).length]));
 const sum=list=>(list.reduce((sum,row)=>sum+Math.round(Number(row.amount)*100),0)/100).toFixed(2);
 const totals={total:sum(rows),settled:sum(rows.filter(row=>row.status==='settled')),pending:sum(rows.filter(row=>row.status==='pending'))};
 return {rows,source:{label:'TikTok 联盟订单导入',dateBasis:'order_date',statusCounts,totals,currency,fileName:String(fileName).split(/[\\/]/).at(-1).slice(0,200),importedAt:new Date().toISOString(),start:dates[0],end:dates.at(-1),note:`${rows.length} 条明细，${new Set(rows.map(r=>r.order_id)).size} 个订单；订单日期 ${dates[0]} 至 ${dates.at(-1)}。已结算使用实际标准佣金＋实际店铺广告佣金，待结算使用对应预计佣金；不符合条件 ${statusCounts.ineligible} 条保留在明细中，不计入合计。日期统一按订单创建日期筛选，与 TikTok 联盟订单一致；结算日期仅用于展示。店铺名称暂不显示。`}};
}

function europeanNumber(value) {
 let v=String(value).replace(/[€%\s\u00a0]/g,'');
 if(!/^\d+(?:\.\d{3})*(?:,\d+)?$/.test(v))throw Error('智能营销指标格式发生变化，请检查 Seller 页面。');
 v=v.replaceAll('.','').replace(',','.');const n=Number(v);
 if(!Number.isFinite(n)||n<0)throw Error('智能营销指标无效。');return n;
}
export function normalizeSmartSnapshot(raw) {
 if(!/^https:\/\/seller-es\.tiktok\.com\/promotion\/program-center\/smart-program\/(register|manage)$/.test(raw?.url||'')||raw.currency!=='EUR'||!Array.isArray(raw.products))throw Error('请打开西班牙 Seller 智能营销页面。');
 const start=isoDate(raw.start),end=isoDate(raw.end);if(start>end||!Number.isFinite(Date.parse(raw.capturedAt)))throw Error('营销日期范围或读取时间无效。');
 const products=raw.products.map(c=>{
  if(c.length<5)throw Error('商品表格列不完整。');
  const match=c[0].match(/\bID:\s*(\d+)/);if(!match)throw Error('商品编号无法识别。');
  const orders=europeanNumber(c[3]),newCustomers=europeanNumber(c[4]);
  if(!Number.isSafeInteger(orders)||!Number.isSafeInteger(newCustomers))throw Error('商品数量无效。');
  return {id:match[1],name:c[0].slice(0,match.index).trim(),category:c[1],gmv:europeanNumber(c[2]),orders,newCustomers};
 });
 if(new Set(products.map(p=>p.id)).size!==products.length)throw Error('商品表格存在重复编号。');
 return {source:'TikTok Seller 智能营销页面',url:raw.url,currency:'EUR',start,end,capturedAt:raw.capturedAt,updatedText:raw.updatedText||'',roi:europeanNumber(raw.roi),gmv:europeanNumber(raw.gmv),cost:europeanNumber(raw.cost),rate:europeanNumber(raw.rate),products,pages:raw.pages||1,verifiedProductCount:products.length};
}

export async function readSmartFromBrowser(progress=()=>{}) {
 const targets=await browserPages();
 const target=targets.find(p=>p.type==='page'&&/^https:\/\/seller-es\.tiktok\.com\/promotion\/program-center\/smart-program\/(register|manage)(?:[?]|$)/.test(p.url));
 if(!target)throw Error('请打开 Seller 智能营销页面后重试。');
 const b=await connectPage(target),expression='('+smartPageSnapshot.toString()+')()';
 const read=async()=>{
  let previous='';let stable=0;
  return b.wait(`(()=>{const value=${expression};return value})()`,60000).then(async()=>{
   const until=Date.now()+45000;
   while(Date.now()<until){
    const value=await b.evaluate(expression);
    if(value){const signature=JSON.stringify({...value,capturedAt:''});if(signature===previous)stable++;else stable=0;previous=signature;if(stable>=2)return value}
    else {previous='';stable=0}
    await new Promise(resolve=>setTimeout(resolve,500));
   }throw Error('智能营销数据尚未稳定加载，未覆盖原数据，请稍后重试。');
  });
 };
 const pager=direction=>`[...document.querySelectorAll('[class*="pagination-item-${direction}"]')].find(e=>e.getClientRects().length&&!String(e.className).includes('disabled'))`;
 try{
  const raw=await collectSmartPages({read,progress,
   first:async()=>{await b.click(`[...document.querySelectorAll('[class*="pagination-item"]')].find(e=>e.getClientRects().length&&e.textContent.trim()==='1')`);await b.wait(`${expression}?.page===1`)},
   next:async page=>{await b.click(pager('next'));await b.wait(`${expression}?.page===${page+1}`,30000)}
  });return normalizeSmartSnapshot(raw);
 }finally{b.close()}
}

export function reportStore(directory) {
 const file=join(directory,'reports.json');let queue=Promise.resolve();
 const read=async()=>{try{return JSON.parse(await readFile(file,'utf8'))}catch(e){if(e.code==='ENOENT')return {};throw Error('本地 TikTok 数据读取失败，请检查数据文件。')}};
 const update=(key,value)=>{
  const task=queue.then(async()=>{const previous=await read();await mkdir(directory,{recursive:true});
   if(previous[key])await writeFile(join(directory,`backup-${key}-${Date.now()}.json`),JSON.stringify(previous[key]));
   const next={...previous,[key]:value};await writeFile(file+'.tmp',JSON.stringify(next,null,2));await rename(file+'.tmp',file);return next;
  });queue=task.catch(()=>{});return task;
 };return {read,update};
}

export function tiktokPlugin(){
 let root;
 const attach=server=>{
  const store=persistentReportStore(root,reportStore(join(root,'.local','tiktok')));
  server.httpServer?.once('close',()=>{void store.close().catch(()=>{})});
  const sync=createSyncManager({store,smart:progress=>refreshSmart(()=>readSmartFromBrowser(progress)),orders:progress=>syncOrderReports(root,progress),fbt:progress=>readProductEstimates(progress)});
  server.middlewares.use(async(req,res,next)=>{
   const path=(req.url||'').split('?')[0];if(!path.startsWith('/api/tiktok/'))return next();
   const send=(status,body)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(body))};
   const host=req.headers.host,port=req.socket.localPort;
   if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||![`127.0.0.1:${port}`,`localhost:${port}`,`[::1]:${port}`].includes(host)||req.headers['x-tiktok-request']!=='1'||(req.headers.origin&&req.headers.origin!==`http://${host}`)||req.headers['sec-fetch-site']==='cross-site')return send(403,{error:'仅允许在本机财务页面读取 TikTok 数据。'});
   try{
    if(path==='/api/tiktok/connection'&&req.method==='GET')return send(200,{...await connectionStatus(),job:sync.status(),storage:await store.status()});
    if(path==='/api/tiktok/database/status'&&req.method==='GET')return send(200,await store.status());
    if(path==='/api/tiktok/database/configure'&&req.method==='POST'){
     if(sync.status().status==='running')return send(409,{error:'正在获取 TikTok 数据，请等待完成后再配置数据库。'});
     if(!req.headers['content-type']?.startsWith('application/json'))return send(415,{error:'配置格式无效。'});
     const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>8192)return send(413,{error:'数据库配置内容过大。'});chunks.push(chunk)}
     return send(200,await store.configure(JSON.parse(Buffer.concat(chunks).toString('utf8'))));
    }
    if(path==='/api/tiktok/login'&&req.method==='POST'){if(sync.status().status==='running')return send(409,{error:'正在获取数据，请等待完成后再切换登录。'});return send(200,await openSeller(root))}
    if(path==='/api/tiktok/sync'&&req.method==='POST'){await store.ready();return send(202,sync.start())}
    if(path==='/api/tiktok/reports'&&req.method==='GET')return send(200,await store.read());
    if(sync.status().status==='running'&&req.method==='POST')return send(409,{error:'正在获取最新数据，请等待完成后再导入其他文件。'});
    if(path==='/api/tiktok/smart/read'&&req.method==='POST'){return send(200,await store.update('smart',await readSmartFromBrowser()))}
    if(path==='/api/tiktok/affiliate/import'&&req.method==='POST'){
     if(!req.headers['content-type']?.startsWith('application/json'))return send(415,{error:'请上传 CSV 文件。'});
     const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>20*1024*1024)return send(413,{error:'CSV 文件超过 20 MB。'});chunks.push(chunk)}
     const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(typeof body.csv!=='string')throw Error('缺少 CSV 文件内容。');
     return send(200,await store.update('affiliate',importAffiliateCSV(body.csv,body.fileName)));
    }
    return send(404,{error:'此 TikTok 数据操作不存在。'});
   }catch(e){return send(400,{error:e instanceof SyntaxError?'文件格式不正确。':e.message})}
  });
 };
 return {name:'local-tiktok-reports',configResolved(config){root=config.root},configureServer:attach,configurePreviewServer:attach};
}
