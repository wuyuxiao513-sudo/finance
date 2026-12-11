import ExcelJS from 'exceljs';

export class ImportError extends Error {}
export const MAX_ROWS=5000;
export const MAX_BYTES=5*1024*1024;
const common=[['id','费用单号',true],['date','计费日期',true],['store','店铺',true]];
export const formats={
 firstmile:{title:'头程整柜物流费用',fields:[...common,['container','柜号',true],['route','运输路线',true],['carrier','物流商',true],['quantity','件数',true],['amount','整柜费用（元）',true],['status','分摊状态',true],['note','备注',false]],statuses:['待分摊','已分摊']},
 storage:{title:'仓储成本',fields:[...common,['warehouse','仓库名称',true],['category_label','费用类型',true],['volume','计费体积 / 件数',false],['unit_price','计费标准',false],['amount','仓储费用（元）',true],['status','核对状态',true],['owner','负责人',false],['note','备注',false]],statuses:['待结算','已核对','已结算']},
};
export function formatFor(kind){if(!Object.hasOwn(formats,kind))throw new ImportError('不支持的费用类型。');return formats[kind]}
function dateText(value){
 if(value instanceof Date&&Number.isFinite(value.getTime()))return value.toISOString().slice(0,10);
 const match=String(value).trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
 if(!match)return '';
 const date=`${match[1]}-${match[2].padStart(2,'0')}-${match[3].padStart(2,'0')}`;
 const timestamp=Date.parse(date+'T00:00:00Z');
 return Number.isFinite(timestamp)&&new Date(timestamp).toISOString().slice(0,10)===date&&date>='1900-01-01'&&date<='9999-12-31'?date:'';
}
export function validateRows(kind,input){
 const spec=formatFor(kind);
 if(!Array.isArray(input)||!input.length)throw new ImportError('“费用数据”工作表没有数据，请从第 2 行开始填写。');
 if(input.length>MAX_ROWS)throw new ImportError(`每次最多上传 ${MAX_ROWS} 条费用。`);
 const seen=new Set(),errors=[],rows=[];
 input.forEach((item,index)=>{
  const row={},line=Number.isInteger(item?._line)?item._line:index+2;
  const fail=(label,message)=>{if(errors.length<30)errors.push(`第 ${line} 行 · ${label}：${message}`)};
  for(const [key,label,required] of spec.fields){
   const value=item?.[key];
   if(value&&typeof value==='object'&&!(value instanceof Date)){fail(label,'请填写文字或数值，不支持公式、链接或错误单元格');continue}
   const str=String(value??'').trim();row[key]=str;
   if(required&&!str){fail(label,'不能为空');continue}
   if(str.length>(key==='note'?2000:key==='id'?100:255)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(str))fail(label,'内容过长或含无效字符');
   if(key==='date'){row.date=dateText(value);if(!row.date)fail(label,'请输入有效日期，例如 2026-12-09')}
   if(key==='amount'){
    if(!/^\d{1,10}(\.\d{1,2})?$/.test(str))fail(label,'请填写非负人民币金额，最多 10 位整数、2 位小数，不带货币符号或逗号');
    else row.amount=Number(str).toFixed(2);
   }
   if(key==='quantity'){if(!/^\d{1,9}$/.test(str))fail(label,'请填写非负整数');else row.quantity=Number(str)}
   if(key==='status'&&!spec.statuses.includes(str))fail(label,`仅支持：${spec.statuses.join('、')}`);
   if(key==='category_label'&&!['海外仓仓租','出入库与操作费'].includes(str))fail(label,'仅支持：海外仓仓租、出入库与操作费');
  }
  if(seen.has(row.id))fail('费用单号','本文件内重复，请合并或使用不同单号');seen.add(row.id);
  row.category=kind==='firstmile'?(row.status==='已分摊'?'allocated':'pending'):(row.category_label==='海外仓仓租'?'rent':'handling');
  rows.push(row);
 });
 if(errors.length)throw new ImportError(errors.join('\n'));
 return rows;
}
export async function parseWorkbook(kind,bytes){
 const spec=formatFor(kind);
 if(bytes.length>MAX_BYTES)throw new ImportError('文件不能超过 5 MB。');
 const book=new ExcelJS.Workbook();
 try{await book.xlsx.load(bytes)}catch{throw new ImportError('无法读取文件，请使用下载的 .xlsx 模板，且不要加密文件。')}
 const sheet=book.getWorksheet('费用数据');
 if(!sheet)throw new ImportError('缺少“费用数据”工作表，请使用本模块下载的模板。');
 if(sheet.rowCount>MAX_ROWS+1)throw new ImportError(`每次最多上传 ${MAX_ROWS} 行费用，请删除多余空行或拆分文件。`);
 const columns=new Map();
 sheet.getRow(1).eachCell((cell,col)=>{
  const label=String(cell.value??'').trim();
  if(columns.has(label))throw new ImportError(`表头“${label}”重复。`);
  columns.set(label,col);
 });
 for(const [,label] of spec.fields)if(!columns.has(label))throw new ImportError(`缺少表头“${label}”，请使用本模块模板。`);
 const input=[];
 for(let line=2;line<=sheet.rowCount;line++){
  const row=sheet.getRow(line),item={_line:line};
  if(!row.hasValues)continue;
  for(const [key,label] of spec.fields)item[key]=row.getCell(columns.get(label)).value;
  if(spec.fields.every(([key])=>item[key]===null||item[key]===undefined||String(item[key]).trim()===''))continue;
  input.push(item);
 }
 return validateRows(kind,input);
}
export async function createTemplate(kind){
 const spec=formatFor(kind),book=new ExcelJS.Workbook();
 book.creator='YassClean';
 const sheet=book.addWorksheet('费用数据');
 sheet.columns=spec.fields.map(([key,header])=>({key,header,width:key==='note'?45:24}));
 sheet.views=[{state:'frozen',ySplit:1}];sheet.autoFilter={from:'A1',to:{row:1,column:spec.fields.length}};
 sheet.getRow(1).height=28;
 sheet.getRow(1).eachCell(cell=>{cell.font={bold:true,color:{argb:'FFFFFFFF'}};cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF23784B'}}});
 spec.fields.forEach(([key],index)=>{
  const column=sheet.getColumn(index+1);column.numFmt=key==='amount'?'0.00':key==='date'?'yyyy-mm-dd':key==='quantity'?'0':'@';
  const choices=key==='status'?spec.statuses:key==='category_label'?['海外仓仓租','出入库与操作费']:null;
  if(choices)sheet.dataValidations.add(`${column.letter}2:${column.letter}${MAX_ROWS+1}`,{type:'list',allowBlank:false,formulae:[`"${choices.join(',')}"`],showErrorMessage:true,errorTitle:'请选择有效值',error:'请使用下拉选项。'});
 });
 const notes=book.addWorksheet('填写说明');notes.columns=[{width:28},{width:100}];
 notes.addRows([['模板',spec.title],['填写位置','在“费用数据”第 2 行开始填写。此说明页不会导入。'],['金额单位','人民币元，非负数，最多两位小数；费用金额直接按填写值汇总。'],['日期','YYYY-MM-DD，例如 2026-12-09，也可使用 Excel 日期单元格。'],['重复导入','同一模块内相同费用单号会更新原记录，不重复新增；请给每笔费用唯一单号。'],['首次导入','成功导入后本模块仅展示上传记录，不与示例费用混合。'],['范围','每次最多 5 MB、5000 行，仅支持 .xlsx；请勿使用公式或合并单元格。'],['核算','用于本模块费用台账；不会自动分摊到订单或重复扣减利润。'],...spec.fields.map(([,label,required])=>[label,required?'必填':'选填']),['分摊 / 核对状态',spec.statuses.join('、')],...(kind==='storage'?[['费用类型','海外仓仓租、出入库与操作费']]:[])]);
 notes.getColumn(2).alignment={wrapText:true,vertical:'top'};
 return Buffer.from(await book.xlsx.writeBuffer());
}
