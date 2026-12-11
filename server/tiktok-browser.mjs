import {spawn} from 'node:child_process';
import {access,mkdir,readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
export const SMART_URL='https://seller-es.tiktok.com/promotion/program-center/smart-program/register';
export const AFFILIATE_URL='https://affiliate.tiktok.com/product/order';
const CDP='http://127.0.0.1:9332';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function browserPages(){const response=await fetch(CDP+'/json/list',{signal:AbortSignal.timeout(2500)});if(!response.ok)throw Error('连接窗口不可用。');return response.json()}
const isPage=(p,url)=>p.type==='page'&&p.url?.split('?')[0]===url;
export async function connectPage(target){
 const address=new URL(target.webSocketDebuggerUrl);
 if(address.hostname!=='127.0.0.1'||address.port!=='9332'||address.protocol!=='ws:')throw Error('Seller 连接地址异常。');
 const ws=new WebSocket(address.href);let serial=0;const pending=new Map();
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{ws.close();reject(Error('Seller 连接超时。'))},5000);ws.onopen=()=>{clearTimeout(timer);resolve()};ws.onerror=()=>{clearTimeout(timer);reject(Error('Seller 连接失败。'))}});
 ws.onmessage=e=>{const msg=JSON.parse(e.data),p=pending.get(msg.id);if(p){pending.delete(msg.id);clearTimeout(p.timer);msg.error?p.reject(Error('Seller 页面操作失败，请刷新登录窗口后重试。')):p.resolve(msg.result)}};
 ws.onclose=()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Seller 窗口已关闭，请重新登录。'))}pending.clear()};
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(()=>{pending.delete(id);reject(Error('Seller 响应超时。'))},12000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}))});
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error('Seller 页面结构发生变化或尚未加载完成，请检查登录窗口。');return r.result.value};
 const wait=async(expression,timeout=20000)=>{const until=Date.now()+timeout;while(Date.now()<until){try{const result=await evaluate(expression);if(result)return result}catch{}await sleep(500)}throw Error('Seller 尚未就绪，请在登录窗口完成登录、验证码或店铺选择后重试。')};
 const click=async expression=>{await sleep(350);const point=await wait(`(()=>{const e=${expression};if(!e||e.disabled||!e.getClientRects().length)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(!e.contains(document.elementFromPoint(x,y)))return null;return {x,y}})()`,6000);await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point})};
 return {call,evaluate,wait,click,close:()=>ws.close()};
}
async function ensurePage(url){
 if(![SMART_URL,AFFILIATE_URL].includes(url))throw Error('不支持此页面。');
 let pages;try{pages=await browserPages()}catch{throw Error('请先点击“登录 TikTok Seller”，完成登录后再获取数据。')}
 const target=pages.find(p=>isPage(p,url));if(target)return target;
 const response=await fetch(CDP+'/json/new?'+encodeURIComponent(url),{method:'PUT',signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw Error('无法打开 Seller 页面，请重新登录。');return response.json();
}
let opening=null;
export function openSeller(root){
 if(opening)return opening;
 opening=(async()=>{
  let running=false;try{await browserPages();running=true}catch{}
  if(!running){
   const chrome=join(process.env.ProgramFiles||'C:\\Program Files','Google','Chrome','Application','chrome.exe');
   try{await access(chrome)}catch{throw Error('未找到 Chrome，请先安装 Chrome 浏览器。')}
   const profile=join(root,'.local','chrome-seller');await mkdir(profile,{recursive:true});
   await new Promise((resolve,reject)=>{const child=spawn(chrome,['--remote-debugging-address=127.0.0.1','--remote-debugging-port=9332',`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check','--new-window',SMART_URL],{detached:true,stdio:'ignore',windowsHide:false});child.once('error',()=>reject(Error('无法打开 Chrome 登录窗口。')));child.once('spawn',()=>{child.unref();resolve()})});
   let ready=false;for(let i=0;i<30;i++){await sleep(300);try{await browserPages();ready=true;break}catch{}}if(!ready)throw Error('Chrome 已启动，请稍后再点击登录。');
  }
  const target=await ensurePage(SMART_URL);await fetch(CDP+'/json/activate/'+encodeURIComponent(target.id),{signal:AbortSignal.timeout(3000)});
  return {message:'已打开 TikTok 官方登录窗口。请完成登录和店铺选择，再回到这里点击“获取最新数据”。'};
 })().finally(()=>{opening=null});return opening;
}
export async function connectionStatus(){
 let pages;try{pages=await browserPages()}catch{return {browserOpen:false,ready:false,message:'未连接，请先登录 TikTok Seller。'}}
 const target=pages.find(p=>p.type==='page'&&/^https:\/\/seller-es\.tiktok\.com\/promotion\/program-center\/smart-program\/(register|manage)(?:[?]|$)/.test(p.url))||pages.find(p=>p.type==='page'&&p.url.startsWith('https://seller-es.tiktok.com/')&&!p.url.includes('/account/'))||pages.find(p=>isPage(p,AFFILIATE_URL));if(!target)return {browserOpen:true,ready:false,message:'窗口已打开，请完成登录并进入智能营销页面。'};
 let b;try{b=await connectPage(target);const ready=await b.evaluate(`(()=>{const text=document.body.innerText;return (location.origin==='https://seller-es.tiktok.com'&&text.includes('商家中心')&&!text.includes('使用手机号登录'))||(location.origin==='https://affiliate.tiktok.com'&&text.includes('导出订单'))})()`);return {browserOpen:true,ready:!!ready,message:ready?'已连接 TikTok Seller；获取时会等待完整报表加载并核对数量。':'请在 TikTok 窗口完成登录、验证码和店铺选择。'}}catch{return {browserOpen:true,ready:false,message:'正在等待 TikTok 页面加载，请稍后重试。'}}finally{b?.close()}
}
export async function refreshSmart(readSmart){
 const target=await ensurePage(SMART_URL),b=await connectPage(target);
 try{
  await b.call('Page.bringToFront');
  await b.wait(`document.body?.innerText.includes('关键指标')`);
  const previous=await b.evaluate(`JSON.stringify([...document.querySelectorAll('input[placeholder="开始日期"],input[placeholder="结束日期"]')].map(e=>e.value))`);
  const navigation=await b.evaluate('performance.timeOrigin');
  await b.call('Page.reload',{ignoreCache:true});
  await b.wait(`performance.timeOrigin!==${navigation}&&document.readyState!=='loading'&&document.body?.innerText.includes('关键指标')`,60000).catch(()=>{throw Error('智能营销页面加载超时，请检查 Seller 登录窗口及网络后重试。')});
  const current=await b.evaluate(`JSON.stringify([...document.querySelectorAll('input[placeholder="开始日期"],input[placeholder="结束日期"]')].map(e=>e.value))`);
  if(previous!==current)throw Error('刷新后 Seller 日期范围发生变化，请在窗口重新选择所需日期后再获取。');
  // The reader waits for stable metrics, then traverses every product page.
  // Retrying the whole traversal repeatedly can hide a changed shop/date range.
  return await readSmart();
 }finally{b.close()}
}
const button=text=>`[...document.querySelectorAll('button')].find(e=>e.getClientRects().length&&e.textContent.trim()===${JSON.stringify(text)})`;
const exportNames=String.raw`[...document.body.innerText.matchAll(/affiliate_orders_\d+\.csv/g)].map(m=>m[0])`;
export function exportCreatedAt(text){
 const m=String(text).match(/在(\d{4})\/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2}):(\d{2})生成完毕/);if(!m)return NaN;
 const wall=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+m[6]);
 const offset=new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Madrid',timeZoneName:'shortOffset'}).formatToParts(wall).find(p=>p.type==='timeZoneName')?.value.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
 if(!offset)return NaN;
 return wall-(offset[1]==='+'?1:-1)*(Number(offset[2])*60+Number(offset[3]||0))*60000;
}
export function chooseFreshExport(rows,existing,submittedAt){return rows.find(r=>/^affiliate_orders_\d+\.csv$/.test(r.name)&&!existing.includes(r.name)&&r.downloadable&&Number.isFinite(r.generatedAt)&&r.generatedAt>=submittedAt-3000)||null}
export async function exportAffiliate(root,importCSV,progress){
 const target=await ensurePage(AFFILIATE_URL),b=await connectPage(target);
 const directory=join(root,'.local','tiktok','exports',String(Date.now()));await mkdir(directory,{recursive:true});
 try{
  await b.call('Page.bringToFront');
  await b.wait(`location.origin+location.pathname===${JSON.stringify(AFFILIATE_URL)}&&Boolean(${button('导出订单')})`);
  // Close only export drawers left open by a previous attempt. No campaign controls are used.
  await b.evaluate(`(()=>{for(const e of document.querySelectorAll('[class*="drawer-close-icon"],[class*="drawer-close-btn"]'))if(e.getClientRects().length)e.click()})()`);
  await b.click(button('导出记录'));await b.wait(`document.body.innerText.includes('近 7 天导出的文件')`);await sleep(800);
  const existing=await b.evaluate(exportNames);
  await b.evaluate(`(()=>{for(const e of document.querySelectorAll('[class*="drawer-close-icon"],[class*="drawer-close-btn"]'))if(e.getClientRects().length)e.click()})()`);
  await b.click(button('导出订单'));await b.wait(`Boolean(${button('导出')})`);
  await b.evaluate(`(()=>{for(const label of document.querySelectorAll('label'))if(['Csv','达人订单'].includes(label.textContent.trim())&&!label.querySelector('input')?.checked)label.click()})()`);
  const restricted=await b.evaluate(`(()=>{const drawer=[...document.querySelectorAll('[class*="drawer-content"]')].find(e=>e.getClientRects().length);if(!drawer)throw Error('drawer');return [...drawer.querySelectorAll('input')].filter(e=>['订单状态','内容类型','输入订单号'].includes(e.placeholder)&&e.value.trim()).map(e=>e.placeholder)})()`);
  if(restricted.length)throw Error(`联盟订单仍有筛选条件（${restricted.join('、')}），请在 Seller 导出窗口清空后重试，避免只覆盖部分订单。`);
  await b.wait(String.raw`(()=>{const count=document.body.innerText.match(/导出订单数量[：:]\s*([\d,]+)/);const e=[...document.querySelectorAll('button')].find(e=>e.getClientRects().length&&e.textContent.trim()==='导出');return count&&Number(count[1].replaceAll(',',''))>0&&e&&!e.disabled})()`,15000).catch(()=>{throw Error('没有可导出的联盟订单，或平台尚未完成数量计算，请检查 Seller 筛选范围后重试。')});
  const info=await b.evaluate(String.raw`(()=>{const labels=[...document.querySelectorAll('input[type="radio"]')].filter(e=>e.checked).map(e=>e.closest('label')?.textContent.trim());const count=document.body.innerText.match(/导出订单数量[：:]\s*([\d,]+)/);const inputs=[...document.querySelectorAll('[class*="drawer"] input')].filter(e=>['开始日期','结束日期'].includes(e.placeholder)).map(e=>e.value);return {labels,count:count?Number(count[1].replaceAll(',','')):null,dates:inputs}})()`);
  if(!info.labels.includes('Csv')||!info.labels.includes('达人订单')||info.count===null)throw Error('无法确认导出格式或订单数量，已停止，未替换原报表。');
  if(info.count===0)throw Error('当前 Seller 筛选范围没有联盟订单，原报表保持不变。');
  if(info.count>100000)throw Error('联盟订单超过平台单次导出限制，请缩小 Seller 日期范围。');
  progress(`正在生成联盟订单报表（${info.count} 条），请等待 TikTok 完成导出…`);
  await b.call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
  const submittedAt=Date.now();
  await b.click(button('导出'));
  await b.wait(`document.body.innerText.includes('近 7 天导出的文件')`,8000).catch(async()=>{await b.click(button('导出记录'))});
  const until=Date.now()+120000;let chosen;
  let attempts=0;
  while(Date.now()<until){
   await sleep(1200);
   const rows=await b.evaluate(String.raw`[...document.querySelectorAll('tr')].map(tr=>({name:tr.innerText.match(/affiliate_orders_\d+\.csv/)?.[0]||'',generatedText:tr.innerText,downloadable:[...tr.querySelectorAll('button')].some(e=>e.textContent.trim()==='下载'&&!e.disabled)})).filter(r=>r.name)`);
   chosen=chooseFreshExport(rows.map(r=>({...r,generatedAt:exportCreatedAt(r.generatedText)})),existing,submittedAt);if(chosen)break;
   if(++attempts%8===0){await b.evaluate(`(()=>{for(const e of document.querySelectorAll('[class*="drawer-close-icon"],[class*="drawer-close-btn"]'))if(e.getClientRects().length)e.click()})()`);await b.click(button('导出记录'))}
  }
  if(!chosen)throw Error('TikTok 尚未完成本次报表导出，请稍后重试；未使用旧文件冒充最新数据。');
  progress('正在下载并核对联盟佣金…');
  const download=`[...document.querySelectorAll('tr')].find(tr=>tr.innerText.includes(${JSON.stringify(chosen.name)}))?.querySelector('button')`;
  await b.click(download);
  let csv;
  for(let i=0;i<80;i++){await sleep(500);const files=await readdir(directory);if(files.includes(chosen.name)){csv=await readFile(join(directory,chosen.name),'utf8');break}}
  if(!csv)throw Error('报表下载未完成，请检查 TikTok 登录窗口后重试。');
  const report=importCSV(csv,chosen.name);
  if(report.rows.length!==info.count)throw Error(`导出应有 ${info.count} 条，实际读取 ${report.rows.length} 条，已停止更新。`);
  report.source.label='TikTok 联盟订单在线获取';report.source.exportedAt=new Date(chosen.generatedAt).toISOString();report.source.exportRange=info.dates;report.source.expectedRows=info.count;report.source.verifiedRows=report.rows.length;
  return report;
 }finally{b.close()}
}

export function syncSummary(key,value){
 if(key==='fbt')return {count:value.products.length,expectedCount:value.total,pages:value.pages,missing:value.missing,shop:value.shop};
 return key==='smart'?{count:value.products?.length??0,pages:value.pages||1,start:value.start,end:value.end,platformUpdatedAt:value.updatedText||''}:{count:value.rows?.length??0,orders:new Set((value.rows||[]).map(row=>row.order_id)).size,start:value.source?.start,end:value.source?.end,exportRange:value.source?.exportRange||[],expectedCount:value.source?.expectedRows??value.rows?.length??0};
}
export function createSyncManager({store,smart,affiliate,orders,fbt}){
 let job={id:'',status:'idle',message:'',results:{}};let active;
 const tasks=[['smart',smart],['affiliate',affiliate],['orders',orders],['fbt',fbt]].filter(([,read])=>typeof read==='function');
 return {
  status:()=>structuredClone(job),
  start(){
   if(active)return structuredClone(job);
   job={id:String(Date.now()),status:'running',message:'正在刷新智能营销数据…',startedAt:new Date().toISOString(),results:{}};
   active=(async()=>{
    for(const [key,read] of tasks){
     try{if(key==='affiliate')job.message='正在进入联盟订单，准备导出最新报表…';job.currentTask=key;job.updatedAt=new Date().toISOString();const value=await read(message=>{job.message=message;job.updatedAt=new Date().toISOString()});if(key==='orders'){job.results.orders={ok:true,...value};continue}await store.update(key,value);
      if(store.read){const saved=(await store.read())[key];if(JSON.stringify(saved?.rows||saved?.products)!==JSON.stringify(value.rows||value.products)){
       // MySQL JSON object key order is not significant; compare values using stable keys.
       const rows=key==='smart'||key==='fbt'?value.products:value.rows,persisted=key==='smart'||key==='fbt'?saved?.products:saved?.rows;
       const canonical=list=>JSON.stringify(list?.map(row=>Object.keys(row).sort().map(k=>[k,row[k]])));
       if(canonical(rows)!==canonical(persisted))throw Error('保存后的明细核对未通过，请重新获取。');
      }}
      job.results[key]={ok:true,updatedAt:new Date().toISOString(),...syncSummary(key,value),...(key==='affiliate'?{currency:value.source?.currency,totals:value.source?.totals,statusCounts:value.source?.statusCounts}:{})}}
     catch(e){job.results[key]={ok:false,error:e.message}}
    }
    const successes=Object.values(job.results).filter(r=>r.ok).length;
    job.status=successes===tasks.length?'completed':successes?'partial':'failed';job.finishedAt=new Date().toISOString();job.message=successes===tasks.length?'本次请求的报表均已更新。':successes?'部分数据已更新，失败的模块保留原数据。':'获取失败，原有数据已保留。';
   })().finally(()=>{active=null});return structuredClone(job);
  },
  wait:()=>active||Promise.resolve(),
 };
}
