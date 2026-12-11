import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import http from 'node:http';
import {once} from 'node:events';
import {expenseMiddleware} from '../server/expense-import.mjs';
import {formats,createTemplate,parseWorkbook,validateRows} from '../server/expense-workbook.mjs';
const first={id:'FCL-001',date:'2026-12-09',store:'测试店铺',container:'CONT-001',route:'宁波 → 洛杉矶',carrier:'测试物流',quantity:20,amount:'100.25',status:'待分摊',note:''};
const storage={id:'WH-001',date:'2026-12-08',store:'测试店铺',warehouse:'测试仓库',category_label:'海外仓仓租',volume:'10 托盘',unit_price:'10 元 / 托',amount:'100.00',status:'已核对',owner:'',note:''};
async function workbook(kind,rows){const book=new ExcelJS.Workbook();await book.xlsx.load(await createTemplate(kind));const sheet=book.getWorksheet('费用数据');for(const row of rows)sheet.addRow(formats[kind].fields.map(([key])=>row[key]??''));return {book,sheet,bytes:()=>book.xlsx.writeBuffer()}}
test('两种空模板可读取，未包含会误导入的示例记录',async()=>{for(const kind of ['firstmile','storage']){const book=new ExcelJS.Workbook();await book.xlsx.load(await createTemplate(kind));assert.equal(book.getWorksheet('费用数据').actualRowCount,1);assert.ok(book.getWorksheet('填写说明'));await assert.rejects(parseWorkbook(kind,await book.xlsx.writeBuffer()),/没有数据/)} });
test('两种模板正确解析金额、类型、日期和文本编号',async()=>{for(const [kind,row] of [['firstmile',first],['storage',storage]]){const source=await workbook(kind,[row]);const result=await parseWorkbook(kind,await source.bytes());assert.equal(result.length,1);assert.equal(result[0].amount,row.amount);assert.equal(result[0].date,row.date);assert.equal(result[0].category,kind==='firstmile'?'pending':'rent')}});
test('Excel 日期单元格和闰年处理',async()=>{const source=await workbook('firstmile',[{...first,date:new Date('2024-02-29T00:00:00Z')}]);assert.equal((await parseWorkbook('firstmile',await source.bytes()))[0].date,'2024-02-29');assert.throws(()=>validateRows('firstmile',[{...first,date:'2026-02-29'}]),/第 2 行.*计费日期/)});
test('全批次拒绝缺字段、非法金额、状态、件数和重复单号',()=>{
 for(const patch of [{amount:'-1'},{amount:'1.234'},{amount:'NaN'},{amount:'Infinity'},{amount:'1,000'},{quantity:1.1},{status:'unknown'},{store:''},{date:'2026-13-01'}])assert.throws(()=>validateRows('firstmile',[first,{...first,id:'002',...patch}]));
 assert.throws(()=>validateRows('firstmile',[first,first]),/重复/);
 assert.throws(()=>validateRows('storage',[{...storage,category_label:'unknown'}]),/费用类型/);
});
test('缺少模板表头、错误工作表、公式和损坏文件均拒绝',async()=>{
 const source=await workbook('firstmile',[first]);source.sheet.getCell('H2').value={formula:'1+2',result:3};await assert.rejects(parseWorkbook('firstmile',await source.bytes()),/不支持公式/);
 source.sheet.getCell('H2').value=10;source.sheet.getCell('A1').value='wrong';await assert.rejects(parseWorkbook('firstmile',await source.bytes()),/缺少表头/);
 source.sheet.name='wrong';await assert.rejects(parseWorkbook('firstmile',await source.bytes()),/工作表/);
 await assert.rejects(parseWorkbook('firstmile',Buffer.from('invalid')),/无法读取文件/);
});
test('导入不依赖客户端计算的分类',()=>{assert.equal(validateRows('firstmile',[{...first,category:'allocated'}])[0].category,'pending');assert.equal(validateRows('storage',[{...storage,category:'handling'}])[0].category,'rent')});
test('上传接口拒绝跨站访问，非法文件不会保存',async()=>{
 let saves=0;const middleware=expenseMiddleware({read:async()=>[],save:async()=>{saves++;return {count:1}}});
 const server=http.createServer((req,res)=>middleware(req,res,()=>{res.writeHead(404);res.end()}));server.listen(0,'127.0.0.1');await once(server,'listening');
 const base=`http://127.0.0.1:${server.address().port}/api/expenses/firstmile`;
 try{
  assert.equal((await fetch(base)).status,403);
  assert.equal((await fetch(base,{headers:{'X-Expense-Request':'1',Origin:'https://example.com'}})).status,403);
  const badHostStatus=await new Promise((resolve,reject)=>{http.get(base,{headers:{'X-Expense-Request':'1',Host:'evil.test'}},response=>{response.resume();resolve(response.statusCode)}).on('error',reject)});
  assert.equal(badHostStatus,403);
  const headers={'X-Expense-Request':'1'};
  assert.equal((await fetch(base+'/import',{method:'POST',headers,body:await createTemplate('firstmile')})).status,400);assert.equal(saves,0);
  const source=await workbook('firstmile',[first]),bytes=await source.bytes();
  assert.equal((await fetch(base+'/preview',{method:'POST',headers,body:bytes})).status,200);assert.equal(saves,0);
  assert.equal((await fetch(base+'/import',{method:'POST',headers,body:bytes})).status,200);assert.equal(saves,1);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
});
test('费用 MySQL 持久化、重复更新、两模块隔离及失败不部分保存', {skip:!process.env.FINANCE_TEST_MYSQL_PORT},async()=>{
 const {createExpenseStore}=await import('../server/expense-store.mjs');
 const config={host:'127.0.0.1',port:Number(process.env.FINANCE_TEST_MYSQL_PORT),user:'root',password:'',database:'finance_expense_test'};
 assert.equal(config.port,13306,'测试仅允许使用隔离端口');
 const mysql=(await import('mysql2/promise')).default,admin=await mysql.createConnection({...config,database:undefined});
 await admin.query('CREATE DATABASE IF NOT EXISTS finance_expense_test');
 await admin.query('DROP TABLE IF EXISTS finance_expense_test.finance_expense_entries');
 let store=createExpenseStore(config);
 try{
  await store.save('firstmile',[first]);await store.save('firstmile',[{...first,amount:'200.50'}]);assert.equal((await store.read('firstmile')).length,1);assert.equal((await store.read('firstmile'))[0].amount,'200.50');
  await store.save('storage',[{...storage,id:first.id}]);assert.equal((await store.read('storage')).length,1);
  await assert.rejects(store.save('firstmile',[{...first,id:'002'},{...first,id:'003',amount:'bad'}]));assert.equal((await store.read('firstmile')).length,1);
  await admin.query("CREATE TRIGGER finance_expense_test.reject_fixture BEFORE INSERT ON finance_expense_test.finance_expense_entries FOR EACH ROW BEGIN IF NEW.expense_id='ZZ-FAIL' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='fixture'; END IF; END");
  await assert.rejects(store.save('firstmile',[{...first,id:'AAA'},{...first,id:'ZZ-FAIL'}]));assert.equal((await store.read('firstmile')).length,1);
  await store.close();store=createExpenseStore(config);assert.equal((await store.read('firstmile'))[0].amount,'200.50');
 }finally{await store.close();await admin.end()}
});
