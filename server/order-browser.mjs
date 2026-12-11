import {browserPages,connectPage} from './tiktok-browser.mjs';
import {mkdir,readdir,readFile} from 'node:fs/promises';import {join} from 'node:path';
import {parseOrderWorkbook,groupLines} from './order-workbook.mjs';import {localOrderStore} from './order-store.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const button=label=>`Array.from(document.querySelectorAll('button')).find(e=>e.getClientRects().length&&e.textContent.trim()===${JSON.stringify(label)}&&!e.disabled)`;
const names=`Array.from(document.querySelectorAll('div')).filter(e=>e.getClientRects().length&&e.childElementCount===0&&e.textContent.trim().endsWith('.xlsx')).map(e=>e.textContent.trim())`;
export function financeScope(end){const d=new Date(end+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-89);return {start:d.toISOString().slice(0,10),end}}
export function financeExportButton(){const panels=[...document.querySelectorAll('.p-popover-inner-content')].filter(e=>e.getClientRects().length&&e.innerText.includes('请选择导出的时间范围'));if(panels.length!==1)return null;return [...panels[0].querySelectorAll('button')].find(e=>e.textContent.trim()==='导出'&&!e.disabled&&e.getAttribute('aria-disabled')!=='true')||null}
export function exportRecords(){return [...document.querySelectorAll('div')].filter(e=>e.getClientRects().length&&e.childElementCount===0&&e.textContent.trim().endsWith('.xlsx')).map(e=>{let p=e;for(let i=0;p&&i<7;i++,p=p.parentElement){if(p.querySelector('button')){const name=e.textContent.trim(),time=p.innerText.match(/\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}\s*(?:AM|PM)?/)?.[0]||'';return {name,key:name+'|'+time}}}return {name:e.textContent.trim(),key:e.textContent.trim()}})}
export function freshReport(records,before,accept){return records.find(r=>accept(r.name)&&!before.some(old=>old.key===r.key))}
export function dateChunks(start,end){const chunks=[];for(let d=new Date(start+'T00:00:00Z');d.toISOString().slice(0,10)<=end;){const from=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+89);const to=d.toISOString().slice(0,10)>end?end:d.toISOString().slice(0,10);chunks.push({start:from,end:to});d.setUTCDate(d.getUTCDate()+1)}if(chunks.length>1&&chunks.at(-1).start===chunks.at(-1).end){const previous=chunks.at(-2),last=chunks.at(-1);last.start=previous.end;const d=new Date(previous.end+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);previous.end=d.toISOString().slice(0,10)}return chunks}
async function navigate(b,url,ready){await b.call('Page.bringToFront');const previous=await b.evaluate('performance.timeOrigin');await b.call('Page.navigate',{url});await b.wait(`performance.timeOrigin!==${previous}&&location.href.startsWith(${JSON.stringify(url.split('?')[0])})&&${ready}`,60000);await sleep(700)}
async function waitDownload(b,directory,before,accept,progress=()=>{}){
 const started=Date.now(),until=started+120000;let chosen,lastNotice=0;
 let clicked=false;
 while(Date.now()<until){if(Date.now()-lastNotice>=5000){progress('等待 TikTok 生成新报表，已等待 '+Math.floor((Date.now()-started)/1000)+' 秒（最多 120 秒）…');lastNotice=Date.now();await b.evaluate(`(()=>{const drawer=[...document.querySelectorAll('[class*="drawer"]')].some(e=>e.getClientRects().length&&e.innerText.includes('已导出报告'));if(!drawer){const buttons=[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length);if(location.pathname==='/order'){if(!document.body.innerText.includes('导出订单范围'))buttons.find(e=>e.textContent.trim()==='导出')?.click()}else buttons.find(e=>e.textContent.trim()==='导出历史记录')?.click()}})()`)}const list=await b.evaluate('('+exportRecords.toString()+')()');const fresh=freshReport(list,before,accept);chosen=fresh?.name;if(chosen){const ready=await b.evaluate(`(()=>{const leaf=Array.from(document.querySelectorAll('div')).find(e=>e.childElementCount===0&&e.textContent.trim()===${JSON.stringify(chosen)});let p=leaf;for(let i=0;p&&i<7;i++,p=p.parentElement){const buttons=[...p.querySelectorAll('button')];if(buttons.length){const btn=buttons.find(e=>e.textContent.trim()==='下载'&&!e.disabled);if(!btn)return false;btn.click();return true}}return false})()`);if(ready){clicked=true;break}}await sleep(1000)}
 if(!chosen||!clicked)throw Error('等待 TikTok 新报表超过 120 秒，已结束本阶段；原有数据保留，可重新获取。');
 progress('报表已生成，正在下载并核对文件…');
 for(let i=0;i<120;i++){await sleep(500);const files=(await readdir(directory)).filter(f=>f.endsWith('.xlsx'));const found=files.find(f=>f===chosen.replace(/[<>:"/\\|?*]/g,'_'))||files.find(f=>accept(f));if(found)return {bytes:await readFile(join(directory,found)),fileName:found}}
 throw Error('报表下载未完成，原有数据已保留。');
}
async function downloadOrders(b,root,progress){
 await navigate(b,'https://seller-es.tiktok.com/order',`Array.from(document.querySelectorAll('[role="tab"]')).some(e=>e.textContent.trim()==='全部')`);
 await b.evaluate(`Array.from(document.querySelectorAll('[role="tab"]')).find(e=>e.textContent.trim()==='全部').click()`);await b.wait(`document.body.innerText.includes('显示过去 12 个月的订单')`,60000);await sleep(600);await b.evaluate(`${button('导出')}.click()`);await b.wait(`document.body.innerText.includes('当前标签页的所有订单')`);
 await b.evaluate(`(()=>{for(const e of document.querySelectorAll('label'))if((e.textContent.includes('当前标签页的所有订单')||e.textContent.trim()==='Excel')&&!e.querySelector('input')?.checked)e.click()})()`);
 await sleep(500);const selected=await b.evaluate(`Array.from(document.querySelectorAll('input[type="radio"]:checked')).map(e=>e.closest('label')?.textContent.trim())`);
 if(!selected.includes('Excel')||!selected.some(s=>s?.startsWith('当前标签页的所有订单')))throw Error('无法确认全部订单导出范围。');
 const coverage=await b.evaluate(String.raw`document.body.innerText.match(/显示过去 12 个月的订单[^\n]*/)?.[0]||''`);if(!coverage)throw Error('无法确认订单导出的日期范围，请在 Seller 清空日期筛选。');
 const expected=await b.evaluate(String.raw`(()=>{const text=document.body.innerText;const filter=[...document.querySelectorAll('button')].find(e=>/^筛选/.test(e.textContent))?.textContent.match(/\((\d+)\)/)?.[1]||'0';const search=[...document.querySelectorAll('input')].find(e=>e.placeholder.startsWith('搜索订单 ID'));if(Number(filter)>1||search?.value.trim())return null;return Number(text.match(/筛选出的订单\s*\(([\d,]+)\s*订单\)/)?.[1]?.replaceAll(',',''))||null})()`);
 if(expected>200000)throw Error('订单数量超过平台单次 20 万笔上限，请分批导入。');
 const before=await b.evaluate('('+exportRecords.toString()+')()'),directory=join(root,'.local','tiktok','exports',`${Date.now()}-orders`);await mkdir(directory,{recursive:true});await b.call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:directory});
 progress('正在导出“全部”标签下的所有订单（平台默认过去 12 个月）…');
 await b.evaluate(`Array.from(document.querySelectorAll('button')).filter(e=>e.getClientRects().length&&e.textContent.trim()==='导出'&&!e.disabled).at(-1).click()`);
 const file=await waitDownload(b,directory,before,n=>/^全部.*\.xlsx$/.test(n),progress);const report=await parseOrderWorkbook('orders',file.bytes,file.fileName);if(expected!==null&&report.source.orders!==expected)throw Error(`平台订单数 ${expected}，报表读取 ${report.source.orders}，数量不一致，请重试。`);report.source.coverage=coverage;report.source.expectedOrders=expected;return report;
}
async function selectDate(b,date){const [y,m,d]=date.split('-').map(Number),target=y*12+m;
 for(let i=0;i<180;i++){const current=await b.evaluate(String.raw`(()=>{const e=[...document.querySelectorAll('.p-panel-date-inner')].find(e=>e.getClientRects().length);const m=e?.querySelector('.p-picker-header-value')?.textContent.match(/(\d+)年-(\d+)月/);return m?Number(m[1])*12+Number(m[2]):null})()`);if(current===target)break;if(current===null)throw Error('平台日期选择器尚未就绪。');await b.evaluate(`Array.from(document.querySelectorAll('.p-picker-header .arco-icon-${current>target?'left':'right'}')).find(e=>e.getClientRects().length).parentElement.click()`);await sleep(60)}
 await b.evaluate(`(()=>{const p=Array.from(document.querySelectorAll('.p-panel-date-inner')).find(e=>e.getClientRects().length);const c=Array.from(p.querySelectorAll('.p-picker-cell-in-view:not(.p-picker-cell-disabled)')).find(e=>Number(e.textContent)===${d});if(!c)throw Error('date');c.click()})()`);await sleep(120);
}
async function downloadFinance(b,root,kind,scope,progress){
 const query=kind==='settled'?'subTab=bills&tab=statements':'subTab=open-bill&tab=on-hold';
 await navigate(b,'https://seller-es.tiktok.com/finance/bills?'+query,`Boolean(${button('导出历史记录')})&&Array.from(document.querySelectorAll('[role="tab"][aria-selected="true"]')).some(e=>e.textContent.trim()===${JSON.stringify(kind==='settled'?'结算单':'未结算')})`);
 await b.evaluate(`${button('导出历史记录')}.click()`);await b.wait(`document.body.innerText.includes('已导出报告')`);await b.wait(`(${names}).length>0||/暂无|无导出记录/.test(document.body.innerText)`);const before=await b.evaluate('('+exportRecords.toString()+')()');
 await b.evaluate(`(()=>{for(const e of document.querySelectorAll('[class*="drawer-close-icon"],[class*="drawer-close-btn"]'))if(e.getClientRects().length)e.click()})()`);
 // Navigation closes all export panels consistently across the two Seller pages.
 await navigate(b,'https://seller-es.tiktok.com/finance/bills?'+query,`Boolean(${button('导出')})`);
 progress('正在打开'+(kind==='settled'?'结算单':'未结算表')+'导出日期面板…');await b.evaluate(`${button('导出')}.click()`);await b.wait(`document.body.innerText.includes('请选择导出的时间范围')`);
 await b.evaluate(`Array.from(document.querySelectorAll('div')).find(e=>e.getClientRects().length&&e.childElementCount===0&&e.textContent==='开始时间').click()`);
 await b.wait(`Boolean(document.querySelector('.p-panel-date-inner'))`,15000);await selectDate(b,scope.start);await selectDate(b,scope.end);await b.evaluate(`${button('确认')}.click()`);await b.wait(`Boolean((${financeExportButton.toString()})())`,15000);
 const directory=join(root,'.local','tiktok','exports',`${Date.now()}-${kind}`);await mkdir(directory,{recursive:true});await b.call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:directory});progress(`正在导出${kind==='settled'?'结算单':'未结算表'}：${scope.start} 至 ${scope.end}…`);
 await b.evaluate(`(${financeExportButton.toString()})().click()`);
 await b.wait(`!(${financeExportButton.toString()})()`,15000).catch(()=>{throw Error('导出提交后平台未确认，请检查提示。不会重复点击导出，原数据保留。')});
 await sleep(600);
 // Pending report filenames are based on dates, so a fresh repeat shares its name.
 // Only the first matching record in the new drawer is allowed; wait for it to finish.
 const expected=kind==='unsettled'?`Onhold-unsettled-orders-${scope.start.replaceAll('-','/')}-${scope.end.replaceAll('-','/')}`:'';
 const file=await waitDownload(b,directory,before,n=>kind==='settled'?/^income_.*\.xlsx$/.test(n):n.startsWith(expected)||n.startsWith(expected.replaceAll('/','_')),message=>progress(`${kind==='settled'?'结算单':'未结算表'} ${scope.start} 至 ${scope.end}：${message}`));
 const report=await parseOrderWorkbook(kind,file.bytes,file.fileName,'EUR',true);if(report.source.scope?.start!==scope.start||report.source.scope?.end!==scope.end)throw Error('平台报表日期与请求日期不一致，已停止更新。');return report;
}
export async function syncOrderReports(root,progress){
 const existing=(await browserPages()).find(p=>p.type==='page'&&p.url.startsWith('https://seller-es.tiktok.com/'));if(!existing)throw Error('请先登录 TikTok Seller。');const target=await(await fetch('http://127.0.0.1:9332/json/new?'+encodeURIComponent('https://seller-es.tiktok.com/order'),{method:'PUT'})).json();const b=await connectPage(target),store=localOrderStore(root);
 try{await b.call('Page.bringToFront');const orders=await downloadOrders(b,root,progress);const collected=[orders];
 const end=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const chunks=[financeScope(end)];if(chunks.length>24)throw Error('历史范围超过自动导出限制，请分批手动导入。');
 for(const kind of ['settled','unsettled']){const reports=[];for(const scope of chunks){const report=await downloadFinance(b,root,kind,scope,progress);reports.push(report)};const lines=reports.flatMap(r=>r.lines),report={kind,lines,rows:groupLines(kind,lines),source:{...reports.at(-1).source,scope:{start:chunks[0].start,end},rows:groupLines(kind,lines).length,orders:new Set(lines.map(r=>r.orderId)).size,rawCount:reports.reduce((s,r)=>s+r.source.rawCount,0),files:reports.map(r=>r.source.fileName)}};collected.push(report);}
 await store.saveMany(collected);
 const saved=await store.read();return {count:orders.rows.length,orders:orders.source.orders,start:orders.source.start,end:orders.source.end,coverage:orders.source.coverage,settled:saved.reports.settled.rows.length,unsettled:saved.reports.unsettled.rows.length};
 }finally{b.close();await fetch('http://127.0.0.1:9332/json/close/'+target.id).catch(()=>{})}
}
