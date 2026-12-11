import test from 'node:test';import assert from 'node:assert/strict';import ExcelJS from 'exceljs';
import {parseOrderWorkbook} from '../server/order-workbook.mjs';
test('settlement import retains platform commission and groups signed entries',async()=>{
 const workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('Settlement');
 sheet.addRow(['Order/adjustment ID','SKU ID','Quantity','Order created date','Statement date','Type','Total settlement amount','Customer payment','TikTok Shop commission fee','Status']);
 sheet.addRow(['123','456',1,'2026-12-01','2026-12-02','Order','10','12','-1,25','Paid']);
 sheet.addRow(['123','456',1,'2026-12-01','2026-12-02','Order','0.25','0','0.25','Paid']);
 const result=await parseOrderWorkbook('settled',await workbook.xlsx.writeBuffer(),'settlement.xlsx');
 assert.deepEqual(result.lines.map(r=>r.platformCommission),[-125,25]);assert.equal(result.rows[0].platformCommission,-100);assert.equal(result.rows[0].quantity,1);
});
