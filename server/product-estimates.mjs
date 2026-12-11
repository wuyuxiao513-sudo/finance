export function parseEstimate(text){
 const m=String(text).match(/(?:预计运费|Estimated shipping fee|Estimated shipping cost|Gastos de envío estimados)\s*[:：]?\s*([\d.,]+)\s*(€|EUR|£|GBP|\$|USD)/i);
 if(!m)return null;let n=m[1];if(n.includes(','))n=n.lastIndexOf(',')>n.lastIndexOf('.')?n.replaceAll('.','').replace(',','.'):n.replaceAll(',','');
 if(!/^\d+(?:\.\d{1,2})?$/.test(n))throw Error('商品预计运费格式无法识别。');const cents=Math.round(Number(n)*100);if(!Number.isSafeInteger(cents))throw Error('商品预计运费超出范围。');return {cents,currency:({'€':'EUR','£':'GBP','$':'USD'})[m[2]]||m[2].toUpperCase(),platformText:m[0]};
}
export async function collectProductEstimates(adapter,progress=()=>{}){
 const listed=new Map();let expected=null,shop='',pages=0;const signatures=new Set();
 for(;;){const snapshot=await adapter.list();if(!snapshot.shop)throw Error('无法确认当前店铺，原数据保持不变。');if(shop&&shop!==snapshot.shop)throw Error('读取期间店铺发生变化，请重新获取。');shop=snapshot.shop;
 if(snapshot.total!=null){if(expected!==null&&expected!==snapshot.total)throw Error('读取期间商品总数变化，请重试。');expected=snapshot.total;}
 const signature=snapshot.products.map(p=>p.id).join(',');if(signatures.has(signature))throw Error('商品翻页没有前进，未覆盖原数据。');signatures.add(signature);pages++;
 for(const product of snapshot.products){if(!/^\d{10,30}$/.test(product.id))throw Error('商品编号不完整。');if(listed.has(product.id))throw Error('商品分页存在重复，请重新获取。');listed.set(product.id,product)}
 progress(`正在核对全部商品：已读取 ${listed.size}${expected===null?'':' / '+expected} 件…`);
 if(!snapshot.hasNext)break;if(pages>=500)throw Error('商品分页超过读取上限。');await adapter.next();
 }
 if(expected===null||expected!==listed.size)throw Error(`商品数量核对未通过：列表 ${expected??'未知'}，读取 ${listed.size}。原数据保持不变。`);
 const products=[];for(const product of listed.values()){progress(`正在读取商品预计运费：${products.length+1} / ${listed.size}…`);const detail=await adapter.detail(product);if(detail.shop!==shop)throw Error('商品页店铺与列表不一致，已停止读取。');if(detail.id!==product.id)throw Error('商品详情与列表编号不一致。');const estimate=parseEstimate(detail.text);if(!estimate&&!detail.unavailable)throw Error(`商品 ${product.id} 预计运费尚未加载，原数据保持不变。`);products.push({...product,estimateCents:estimate?.cents??null,currency:estimate?.currency??null,platformText:estimate?.platformText||detail.unavailable,weight:detail.weight||'',dimensions:detail.dimensions||'',capturedAt:new Date().toISOString()});}
 return {source:'TikTok 商品编辑页 · 物流信息 · 预计运费',shop,products,total:expected,pages,capturedAt:new Date().toISOString(),missing:products.filter(p=>p.estimateCents===null).length};
}
