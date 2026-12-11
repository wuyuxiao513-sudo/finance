export type SmartReport={source:string;url:string;currency:string;start:string;end:string;capturedAt:string;updatedText:string;roi:number;gmv:number;cost:number;rate:number;products:{id:string;name:string;category:string;gmv:number;orders:number;newCustomers:number}[]};
export function matchesSmartRange(report:SmartReport,start:string,end:string){return (!start&&!end)||(start===report.start&&end===report.end)}
export function tiktokUserMessage(message:string){return /MySQL|数据库|finance_v2|DPAPI|Windows 凭据/i.test(message)?'数据服务暂不可用，请稍后重试。':message}
export async function tiktokRequest(path='reports',body?:unknown){
 const response=await fetch('/api/tiktok/'+path,{method:body===undefined?'GET':'POST',headers:{'X-Tiktok-Request':'1',...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('TikTok 数据服务不可用，请通过本机项目服务打开页面。');
 const data=await response.json();if(!response.ok)throw Error(tiktokUserMessage(data.error||'TikTok 数据读取失败。'));return data;
}
