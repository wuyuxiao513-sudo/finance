import {createTemplate,parseWorkbook,formatFor,ImportError,MAX_BYTES} from './expense-workbook.mjs';
import {localExpenseStore} from './expense-store.mjs';

async function readBody(req){
 let size=0;const chunks=[];
 for await(const chunk of req){size+=chunk.length;if(size>MAX_BYTES)throw new ImportError('文件不能超过 5 MB。');chunks.push(chunk)}
 return Buffer.concat(chunks);
}
export function expenseMiddleware(store){return async(req,res,next)=>{
 if(!req.url?.startsWith('/api/expenses/'))return next();
 const json=(status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(value))};
 try{
  const host=req.headers.host,port=req.socket.localPort;
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||!['127.0.0.1:'+port,'localhost:'+port,'[::1]:'+port].includes(host)||req.headers['x-expense-request']!=='1'||req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==`http://${host}`))return json(403,{error:'请在本机财务页面操作。'});
  const url=new URL(req.url,`http://${host}`),match=url.pathname.match(/^\/api\/expenses\/(firstmile|storage)(?:\/(template|preview|import))?$/);
  if(!match)return json(404,{error:'入口不存在。'});
  const [,kind,action]=match;formatFor(kind);
  if(req.method==='GET'&&action==='template'){
   const bytes=await createTemplate(kind);res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition',`attachment; filename="${kind}-template.xlsx"`);res.end(bytes);return;
  }
  if(req.method==='GET'&&!action)return json(200,{rows:await store.read(kind)});
  if(req.method==='POST'&&(action==='preview'||action==='import')){
   // Re-parse the original workbook on confirmation; client preview cannot bypass validation.
   const rows=await parseWorkbook(kind,await readBody(req));
   if(action==='preview')return json(200,{rows,total:(rows.reduce((sum,row)=>sum+Math.round(Number(row.amount)*100),0)/100).toFixed(2)});
   return json(200,await store.save(kind,rows));
  }
  json(405,{error:'不支持此操作。'});
 }catch(error){json(error instanceof ImportError?400:503,{error:error instanceof ImportError?error.message:'费用数据暂时无法读取或保存，请稍后重试。'})}
}}
export function expenseImportPlugin(){
 const attach=server=>{const store=localExpenseStore(server.config.root);server.middlewares.use(expenseMiddleware(store));server.httpServer?.once('close',()=>{void store.close()})};
 return {name:'finance-expense-import',configureServer:attach,configurePreviewServer:attach};
}
