// Read only the report area. Never use campaign enrollment buttons or private session data.
export function smartPageSnapshot(){
 const url=location.origin+location.pathname;
 if(!/^https:\/\/seller-es\.tiktok\.com\/promotion\/program-center\/smart-program\/(register|manage)$/.test(url))throw Error('page');
 const text=document.body.innerText,section=text.indexOf('关键指标');
 if(section<0||document.querySelector('[aria-busy="true"],[class*="-spin-loading"]'))return null;
 const metric=label=>{const pos=text.indexOf(label,section);if(pos<0)return null;const value=text.slice(pos+label.length).trim().split('\n')[0];return /\d/.test(value)?value:null};
 const roi=metric('投资回报率'),gmv=metric('智能营销 GMV'),cost=metric('商家推广成本'),rate=metric('费率');
 if([roi,gmv,cost,rate].some(value=>value===null))return null;
 const table=[...document.querySelectorAll('table')].find(e=>e.innerText.includes('GMV')&&e.innerText.includes('新客'));
 // Seller uses separate tables for its fixed header and scrollable body.
 const container=table?.closest('.theme-arco-table,.arco-table,.core-table')||table?.parentElement?.parentElement;
 const products=container?[...container.querySelectorAll('tbody tr')].filter(row=>/ID:\s*\d+/.test(row.innerText)).map(row=>[...row.querySelectorAll('td')].map(cell=>cell.innerText)):[];
 if(!products.length&&(!container||!['暂无数据','No data'].some(label=>container.innerText.includes(label))))return null;
 const pages=[...document.querySelectorAll('[class*="pagination-item"]')].filter(e=>e.getClientRects().length);
 const current=pages.find(e=>String(e.className).includes('item-active'));
 const next=pages.find(e=>String(e.className).includes('item-next'));
 const page=current?Number(current.textContent.trim()):1;
 if(!Number.isInteger(page)||page<1)return null;
 const totalText=next?.closest('[class*="pagination"]')?.innerText||'';
 const total=totalText.match(/共\s*([\d,]+)\s*条/);
 const dates=[...document.querySelectorAll('input')].filter(e=>e.getClientRects().length);
 const search=dates.filter(e=>e.placeholder==='搜索商品').map(e=>e.value).find(Boolean);
 return {url,capturedAt:new Date().toISOString(),currency:'EUR',start:dates.find(e=>e.placeholder==='开始日期')?.value.replaceAll('/','-'),end:dates.find(e=>e.placeholder==='结束日期')?.value.replaceAll('/','-'),updatedText:text.match(/所有指标上次更新时间：[^\n]+/)?.[0]||'',roi,gmv,cost,rate,products,page,hasNext:!!next&&!String(next.className).includes('disabled')&&next.getAttribute('aria-disabled')!=='true',total:total?Number(total[1].replaceAll(',','')):null,search:search||'',shopLabel:text.slice(0,text.indexOf('首页')).match(/\(([^()]+)\)/)?.[1]||''};
}
const identity=raw=>JSON.stringify([raw.start,raw.end,raw.currency,raw.roi,raw.gmv,raw.cost,raw.rate,raw.updatedText,raw.shopLabel]);
export async function collectSmartPages({read,first,next,progress=()=>{}}){
 let snapshot=await read();
 if(snapshot.page!==1){await first();snapshot=await read();if(snapshot.page!==1)throw Error('无法返回商品第一页，未更新智能营销数据。')}
 if(snapshot.search)throw Error('智能营销仍有商品搜索条件，请清空搜索后获取完整数据。');
 const base=snapshot,products=[],seen=new Set();let page=1;
 while(true){
  if(snapshot.page!==page||identity(snapshot)!==identity(base)||snapshot.search)throw Error('获取期间店铺、日期或指标发生变化，未保存不完整的营销数据，请重试。');
  if(page>200||products.length+snapshot.products.length>10000)throw Error('智能营销商品超过本次获取上限，未替换原数据。');
  for(const product of snapshot.products){
   const id=product[0]?.match(/\bID:\s*(\d+)/)?.[1];
   if(!id||seen.has(id))throw Error('商品分页重复或编号无效，未保存不完整数据。');
   seen.add(id);products.push(product);
  }
  progress(`正在核对智能营销第 ${page} 页，已读取 ${products.length} 个商品…`);
  if(!snapshot.hasNext)break;
  if(!snapshot.products.length)throw Error('商品分页尚未加载完成，未替换原数据。');
  await next(page);snapshot=await read();page++;
 }
 if(base.total!==null&&base.total!==undefined&&products.length!==base.total)throw Error(`智能营销应有 ${base.total} 个商品，实际读取 ${products.length} 个，未替换原数据。`);
 return {...base,products,pages:page,verifiedProductCount:products.length,capturedAt:new Date().toISOString()};
}
