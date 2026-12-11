import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {createHash} from 'node:crypto';
export class OrderImportError extends Error {}
export const KINDS=['orders','settled','unsettled'];
export function cellText(v){if(v instanceof Date)return v.toISOString().slice(0,10);if(v&&typeof v==='object'){if(v.formula||v.sharedFormula)throw new OrderImportError('请上传平台原始导出表，不支持公式单元格。');if(v.richText)return v.richText.map(x=>x.text).join('');return String(v.text??'')}return String(v??'').trim()}
const header=v=>cellText(v).toLowerCase().replace(/\s+/g,' ').trim();
export function amount(v,label){let s=cellText(v).replace(/^[A-Z]{3}\s*|\s*[A-Z]{3}$/g,'').replace(/\s/g,'');if(s.includes(','))s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replaceAll('.','').replace(',','.'):s.replaceAll(',','');if(!/^-?\d+(?:\.\d{1,4})?$/.test(s))throw new OrderImportError(`${label}不是有效金额。`);const n=Math.round(Number(s)*100);if(!Number.isSafeInteger(n))throw new OrderImportError(`${label}超出范围。`);return n}
function identifier(v,label){if(typeof v==='number'&&!Number.isSafeInteger(v))throw new OrderImportError(`${label}已被 Excel 改成不精确数字，请重新下载原始表。`);const s=cellText(v);if(!s||s==='/'||/e\+\d+/i.test(s))throw new OrderImportError(`${label}缺失或不完整。`);return s}
function date(v){const s=cellText(v);let m=s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);if(!m){const us=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+\d+:\d+:\d+\s*(?:AM|PM)$/);if(us)m=[us[0],us[3],us[1],us[2]]}if(!m)throw new OrderImportError('订单日期无法识别。');const result=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;if(new Date(result+'T00:00:00Z').toISOString().slice(0,10)!==result)throw new OrderImportError('订单日期无效。');return result}
// Seller emits one <row> per cell with the same row number. ExcelJS otherwise
// silently keeps only the last cell. Merge physical rows before reading cells.
export async function normalizeWorkbook(bytes){const zip=await JSZip.loadAsync(bytes);let changed=false,total=0;for(const name of Object.keys(zip.files).filter(n=>/^xl\/worksheets\/[^/]+\.xml$/.test(n))){const entry=zip.files[name];if((entry._data?.uncompressedSize||0)>120*1024*1024)throw new OrderImportError('工作表过大。');const xml=await entry.async('string');total+=xml.length;if(total>160*1024*1024)throw new OrderImportError('工作簿过大。');const rows=new Map();let duplicate=false;const fixed=xml.replace(/<sheetData>([\s\S]*?)<\/sheetData>/,(all,inner)=>{for(const m of inner.matchAll(/<row\b([^>]*\br="(\d+)"[^>]*)>([\s\S]*?)<\/row>/g)){if(rows.has(m[2])){duplicate=true;rows.get(m[2]).cells+=m[3]}else rows.set(m[2],{attrs:m[1],cells:m[3]})}return duplicate?'<sheetData>'+[...rows.values()].map(r=>`<row${r.attrs}>${r.cells}</row>`).join('')+'</sheetData>':all});if(duplicate){changed=true;zip.file(name,fixed)}}return changed?zip.generateAsync({type:'nodebuffer'}):bytes}
export async function parseOrderWorkbook(kind,bytes,fileName='',currency='EUR',allowEmpty=false){
 if(!KINDS.includes(kind))throw new OrderImportError('报表类型无效。');if(bytes.length>30*1024*1024)throw new OrderImportError('单个 Excel 文件不能超过 30 MB。');
 if(!/^[A-Z]{3}$/.test(currency))throw new OrderImportError('请选择报表币种。');
 const workbook=new ExcelJS.Workbook();try{await workbook.xlsx.load(await normalizeWorkbook(bytes))}catch(e){if(e instanceof OrderImportError)throw e;throw new OrderImportError('无法读取 Excel，请上传 TikTok 原始 .xlsx 文件。')}
 let sheet,heading,headers;
 for(const s of workbook.worksheets){for(let i=1;i<=Math.min(s.rowCount,15);i++){const h=s.getRow(i).values.map(header);if(h.includes(kind==='orders'?'order id':'order/adjustment id')&&h.includes('sku id')){sheet=s;heading=i;headers=h;break}}if(sheet)break}
 if(!sheet)throw new OrderImportError('未找到订单号和 SKU 字段，请检查报表类型。');
 if(kind==='settled'&&!headers.includes('statement date')||kind==='unsettled'&&!headers.includes('total estimated settlement amount'))throw new OrderImportError('结算单和未结算表类型不匹配。');
 const index=(...names)=>names.map(n=>headers.indexOf(n.toLowerCase())).find(i=>i>0),has=(...names)=>index(...names)!==undefined;
 const required=kind==='orders'?['order id','sku id','quantity','created time']:['order/adjustment id','sku id','quantity','order created date'];for(const name of required)if(!has(name))throw new OrderImportError(`缺少字段：${name}`);
 const lines=[];let rawCount=0,excluded=0;
 sheet.eachRow((row,n)=>{if(n<=heading)return;const get=(...names)=>row.getCell(index(...names)||sheet.columnCount+1).value;
  if(!cellText(get(kind==='orders'?'order id':'order/adjustment id')))return;
  if(kind==='orders'&&cellText(get('order id'))==='Platform unique order ID.'&&cellText(get('sku id'))==='Platform SKU ID.')return;
  rawCount++;
  if(kind!=='orders'&&!/^order$/i.test(cellText(get('type')))){excluded++;return}
  const orderId=identifier(get(kind==='orders'?'order id':'order/adjustment id'),'订单号'),sku=identifier(get('sku id'),'SKU'),quantity=Number(cellText(get('quantity')));
  if(!Number.isInteger(quantity)||quantity<1||quantity>100000)throw new OrderImportError(`第 ${n} 行数量无效。`);
  const line={orderId,sku,quantity,product:cellText(get('product name')),skuName:cellText(get('variation','sku name')),date:date(get(kind==='orders'?'created time':'order created date')),status:kind==='orders'?cellText(get('order status')):kind,currency:cellText(get('currency'))||currency};
  if(!/^[A-Z]{3}$/.test(line.currency))throw new OrderImportError('报表币种无效。');
  if(kind==='orders'){line.currency=cellText(get('order amount')).match(/\b([A-Z]{3})\b/)?.[1]||line.currency;line.payment=amount(get('order amount'),'订单金额');line.paid=Boolean(cellText(get('paid time')));line.refund=cellText(get('order refund amount'))?amount(get('order refund amount'),'退款金额'):0;line.productAmount=has('sku subtotal after discount')?amount(get('sku subtotal after discount'),'商品金额'):null;line.shipping=has('shipping fee after discount')?amount(get('shipping fee after discount'),'买家运费'):null}
  else{line.receipt=amount(get(kind==='settled'?'total settlement amount':'total estimated settlement amount'),'结算金额');line.payment=amount(get('customer payment'),'用户付款');line.statement=cellText(get('statement id'));line.statementDate=kind==='settled'?date(get('statement date')):line.date}
  line.raw=Object.fromEntries(headers.flatMap((h,i)=>h?[[cellText(sheet.getRow(heading).getCell(i).value),cellText(row.getCell(i).value)]]:[]));
  if(kind!=='orders'){
   const optional=(...names)=>{const v=get(...names);return has(...names)&&cellText(v)!==''&&cellText(v)!=='/'?amount(v,names[0]):null};
   line.platformCommission=optional('TikTok Shop commission fee','平台佣金');
   line.sellerShippingDiscount=optional('Seller shipping fee discount','商家运费折扣');
   line.affiliateCommission=optional('Affiliate Commission','Est. affiliate commission');
   line.affiliateAdsCommission=optional('Affiliate Shop Ads commission');
   line.payoutStatus=cellText(get('Status'));line.customerRefund=optional('Customer refund');
  }
  lines.push(line);
 });
 if(!lines.length&&!allowEmpty)throw new OrderImportError('报表没有可导入的商品订单，原数据保持不变。');
 const rows=groupLines(kind,lines);let scope;
 const rangeText=[fileName,...(workbook.getWorksheet('Reports')?.getSheetValues()||[]).slice(0,10).flat().map(cellText)].join(' ');
 const range=rangeText.match(/(\d{4})[\/_-](\d{2})[\/_-](\d{2})\s*-\s*(\d{4})[\/_-](\d{2})[\/_-](\d{2})/);if(range)scope={start:`${range[1]}-${range[2]}-${range[3]}`,end:`${range[4]}-${range[5]}-${range[6]}`};
 return {kind,rows,...(kind!=='orders'?{lines}:{}),source:{fileName,hash:createHash('sha256').update(bytes).digest('hex'),importedAt:new Date().toISOString(),scope,emptyVerified:allowEmpty&&lines.length===0,rawCount,excluded,rows:rows.length,orders:new Set(rows.map(r=>r.orderId)).size,start:rows.map(r=>r.date).sort()[0],end:rows.map(r=>r.date).sort().at(-1)}};
}
export function groupLines(kind,lines){
 const groups=new Map();for(const line of lines){const key=JSON.stringify([line.orderId,line.sku]);const prior=groups.get(key);if(!prior){groups.set(key,{...line,id:key});continue}
  if(prior.currency!==line.currency||prior.date!==line.date)throw new OrderImportError('同一订单 SKU 存在冲突的币种或日期。');
  if(kind==='orders'){if(prior.payment!==line.payment)throw new OrderImportError('同一订单金额不一致。');prior.quantity+=line.quantity;if(prior.productAmount!==null&&line.productAmount!==null)prior.productAmount+=line.productAmount}
  else{prior.quantity=Math.max(prior.quantity,line.quantity);prior.receipt+=line.receipt;prior.payment+=line.payment;for(const key of ['platformCommission','sellerShippingDiscount','affiliateCommission','affiliateAdsCommission','customerRefund'])prior[key]=prior[key]==null||line[key]==null?null:prior[key]+line[key];prior.rawRows??=[prior.raw];prior.rawRows.push(line.raw)}
 }return [...groups.values()];
}
export function goodsRows(reports,costs={}){
 const orders=new Map((reports.orders?.rows||[]).map(r=>[r.id,r]));const settled=new Map((reports.settled?.rows||[]).map(r=>[r.id,r]));const result=new Map((reports.unsettled?.rows||[]).map(r=>[r.id,r]));for(const [id,row]of settled)result.set(id,row);
 return [...result.values()].map(r=>{const quantity=orders.get(r.id)?.quantity??r.quantity,cost=costs[r.sku];return {...r,quantity,unitCost:cost?.cents??null,costCurrency:cost?.currency??'CNY',cost:cost?quantity*cost.cents:null}});
}
