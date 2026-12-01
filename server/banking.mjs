import {randomUUID, createHash} from 'node:crypto';
import {providers} from './providers.mjs';
import {syncWorldFirst, WORLDFIRST_GATEWAYS} from './worldfirst.mjs';

const AUTO_SYNC_MS = 15 * 60 * 1000;
const MAX_ROWS = 10000;
const MAX_CONNECTIONS = 20;
class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const clip = (value, size=200) => String(value ?? '').slice(0,size);
const validCurrency = value => typeof value === 'string' && /^[A-Z]{3}$/.test(value);
function decimal(value) {
  if ((typeof value !== 'number' && typeof value !== 'string') || (typeof value==='string'&&!/^-?\d+(\.\d+)?$/.test(value)) || !Number.isFinite(Number(value))) throw new Error('平台金额格式无法识别，已停止同步。');
  return String(value);
}
const mask = value => value ? `**** ${String(value).slice(-4)}` : '通过企业授权识别';
function upstreamMessage(status, provider) {
  if(status === 401) return '授权凭证无效或已过期，请移除后重新填写正确的企业 API 凭证。';
  if(status === 403) return provider === 'wise' ? 'Wise 拒绝读取：请确认企业注册地区、令牌权限及官方额外认证要求。' : '平台拒绝读取：请检查余额读取权限、目标账户授权与 IP 白名单。';
  if(status === 429) return '平台请求过于频繁，请稍后再次同步。';
  return `平台接口返回异常（HTTP ${status}），请核对授权环境及平台服务状态。`;
}

// Fixed provider URLs only. No arbitrary URL or payment endpoints are exposed.
async function providerRequest(fetcher, url, options, provider) {
  let response;
  try { response = await fetcher(url, {...options, redirect:'error',signal:AbortSignal.timeout(20000)}); }
  catch { throw new Error('无法连接平台接口，请检查网络或稍后重试。'); }
  if (!response.ok) throw new Error(upstreamMessage(response.status, provider));
  try { return await response.json(); } catch { throw new Error('平台返回的数据格式无法识别，请稍后重试。'); }
}
function balanceRow(id, currency, amount) {
  if (!validCurrency(currency)) throw new Error('平台余额缺少有效币种，已停止同步。');
  return {id:String(id),currency,amount:decimal(amount)};
}
function transactionRow(id, date, description, amount, currency) {
  if (!validCurrency(currency) || !Number.isFinite(Date.parse(date))) throw new Error('平台流水格式不完整，已停止同步。');
  return {id:clip(id,180),date:new Date(date).toISOString(),description:clip(description,500),amount:decimal(amount),currency};
}

export async function syncWise(record, fetcher=fetch, now=new Date()) {
  const c=record.credentials;
  const base=record.view.environment==='sandbox'?'https://api.wise-sandbox.com':'https://api.wise.com';
  const root=`${base}/2026Q4/profiles/${c.profileId}`;
  const get=path=>providerRequest(fetcher,root+path,{headers:{Authorization:`Bearer ${c.token}`,'X-External-Correlation-Id':randomUUID()}},'wise');
  const raw=await get('/balances?types=STANDARD,SAVINGS');
  if (!Array.isArray(raw)) throw new Error('Wise 未返回有效余额列表。');
  const balances=raw.map(b=>balanceRow(b.id,b.currency,b.amount?.value));
  const warnings=[],transactions=[];
  const end=now.toISOString(),start=new Date(now.getTime()-30*86400000).toISOString();
  // An account may allow balance reads while denying statement reads.
  for(const b of raw) {
    if(!/^\d+$/.test(String(b.id))) throw new Error('Wise 返回的余额标识无效。');
    try {
      const query=new URLSearchParams({currency:b.currency,intervalStart:start,intervalEnd:end,type:'COMPACT'});
      const statement=await get(`/balance-statements/${b.id}/statement.json?${query}`);
      if(!Array.isArray(statement.transactions)) throw new Error('Wise 未返回有效流水列表。');
      statement.transactions.forEach((t,index)=>{
        // Reference number alone is not unique for all fee/refund statement lines.
        const identity=createHash('sha256').update(JSON.stringify([b.id,t.referenceNumber,t.date,t.amount,t.details,index])).digest('hex').slice(0,24);
        transactions.push(transactionRow(identity,t.date,t.details?.description||t.referenceNumber||'账户变动',t.amount?.value,t.amount?.currency||b.currency));
      });
    } catch(e) { warnings.push(`${b.currency} 对账单未完整读取：${e.message}`); }
  }
  if(transactions.length>MAX_ROWS) warnings.push(`本次流水超过 ${MAX_ROWS} 条，页面仅保留最新 ${MAX_ROWS} 条。`);
  return {balances,transactions:transactions.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,MAX_ROWS),warnings};
}

export async function syncAirwallex(record, fetcher=fetch, now=new Date()) {
  const c=record.credentials;
  const base=record.view.environment==='sandbox'?'https://api.sandbox.airwallex.com':'https://api.airwallex.com';
  if(!record.tokenCache || record.tokenCache.expiresAt < now.getTime()+60000) {
    const headers={'x-client-id':c.clientId,'x-api-key':c.apiKey};
    if(c.accountId) headers['x-login-as']=c.accountId;
    const auth=await providerRequest(fetcher,base+'/api/v1/authentication/login',{method:'POST',headers},'airwallex');
    const expiresAt=Date.parse(auth.expires_at);
    if(typeof auth.token!=='string'||!Number.isFinite(expiresAt)||expiresAt<=now.getTime()) throw new Error('平台未返回有效授权令牌。');
    record.tokenCache={token:auth.token,expiresAt};
  }
  const get=async path=>{
    try{return await providerRequest(fetcher,base+path,{headers:{Authorization:`Bearer ${record.tokenCache.token}`}},'airwallex');}
    catch(e){record.tokenCache=null;throw e;}
  };
  const raw=await get('/api/v1/balances/current?account_type=cash');
  if(!Array.isArray(raw)) throw new Error('平台未返回有效余额列表。');
  const balances=raw.filter(b=>!b.account_type||b.account_type==='cash').map(b=>balanceRow('cash-'+b.currency,b.currency,b.available_amount));
  const warnings=[],rows=new Map();
  let cursor='0',count=0;
  const seen=new Set();
  const from=new Date(now.getTime()-30*86400000).toISOString(),to=now.toISOString();
  try {
    while(cursor!==null) {
      if(seen.has(cursor)) throw new Error('平台分页游标重复，部分流水尚未读取。');
      seen.add(cursor);
      const query=new URLSearchParams({account_type:'cash',from_post_at:from,to_post_at:to,page_size:'1000',page:cursor});
      const page=await get('/api/v1/balances/history?'+query);
      if(!Array.isArray(page.items)||typeof page.has_more!=='boolean') throw new Error('平台流水分页格式无法识别。');
      for(const t of page.items) {
        if(!t.id) throw new Error('平台流水缺少唯一标识。');
        rows.set(String(t.id),transactionRow(t.id,t.posted_at,t.description||t.reference||'余额变动',t.amount,t.currency));
      }
      count++;
      if(!page.has_more) break;
      if(rows.size>=MAX_ROWS||count>=20) {warnings.push(`本次流水较多，仅显示已读取的 ${Math.min(rows.size,MAX_ROWS)} 条，尚有未读取记录。`);break;}
      if(typeof page.page_after!=='string'||!page.page_after) throw new Error('平台未返回下一页标识，部分流水尚未读取。');
      cursor=page.page_after;
    }
  } catch(e) { warnings.push('余额流水未完整读取：'+e.message); }
  return {balances,transactions:[...rows.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,MAX_ROWS),warnings};
}

export function createBankingService({fetcher=fetch,clock=()=>new Date(),schedule=true}={}) {
  // No credentials or bank data are written to disk, browser storage, or logs.
  const connections=new Map();
  const running=new Map();
  const view=record=>structuredClone(record.view);
  const sync=record=>{
    if(running.has(record.view.id)) return running.get(record.view.id);
    const task=(async()=>{
      if(!providers.find(p=>p.id===record.view.providerId)?.ready) throw new RequestError(409,'该渠道尚待官方接口适配，保存资料不代表已绑定。');
      if(record.lastAttempt && clock().getTime()-record.lastAttempt<10000) throw new RequestError(429,'请等待 10 秒后再同步。');
      record.lastAttempt=clock().getTime();
      record.view.status='syncing';record.view.error=null;
      try {
        const connector={wise:syncWise,airwallex:syncAirwallex,worldfirst:syncWorldFirst}[record.view.providerId];
        if(!connector) throw new Error('该渠道尚未完成接口适配。');
        const result=await connector(record,fetcher,clock());
        Object.assign(record.view,result,{lastSync:clock().toISOString(),status:result.warnings.length?'partial':'connected'});
      } catch(e) {
        record.view.status='error';
        // Only our adapter's sanitized messages are public; network response bodies are never relayed.
        record.view.error=clip(e.message,300);
      }
      return view(record);
    })();
    running.set(record.view.id,task);
    task.finally(()=>running.delete(record.view.id)).catch(()=>{});
    return task;
  };
  function validate(body) {
    if(!body||typeof body!=='object'||Array.isArray(body)) throw new RequestError(400,'请填写完整的接入资料。');
    const provider=providers.find(p=>p.id===body.providerId);
    if(!provider) throw new RequestError(400,'请选择支持的银行或平台。');
    if(typeof body.name!=='string'||!body.name.trim()||body.name.length>80) throw new RequestError(400,'请填写 1–80 字的账户名称。');
    if(!['production','sandbox'].includes(body.environment)) throw new RequestError(400,'请选择正式或测试环境。');
    if(provider.environments&&!provider.environments.includes(body.environment)) throw new RequestError(400,'此渠道尚不支持所选环境。');
    if(body.autoSync!==undefined&&typeof body.autoSync!=='boolean') throw new RequestError(400,'自动同步设置无效。');
    if(body.accountNumber!==undefined&&(typeof body.accountNumber!=='string'||body.accountNumber.length>80)) throw new RequestError(400,'账户标识过长或格式不正确。');
    const credentials={};
    for(const field of provider.fields) {
      const value=body.credentials?.[field.key];
      if(value!==undefined&&(typeof value!=='string'||value.length>4096||/[\r\n]/.test(value))) throw new RequestError(400,`${field.label} 格式不正确。`);
      if(field.required&&!value?.trim()) throw new RequestError(400,`请填写 ${field.label}。`);
      credentials[field.key]=value?.trim()||'';
    }
    if(provider.id==='wise'&&!/^\d{1,20}$/.test(credentials.profileId)) throw new RequestError(400,'Profile ID 必须为数字。');
    if(provider.id==='worldfirst'&&!WORLDFIRST_GATEWAYS.includes(credentials.gateway)) throw new RequestError(400,'请选择与万里汇开发者中心分配信息一致的官方网关。');
    return {provider,credentials};
  }
  const state=()=>({providers,connections:[...connections.values()].map(view),storage:'memory',autoSyncMinutes:15});
  async function create(body) {
    const {provider,credentials}=validate(body);
    if(connections.size>=MAX_CONNECTIONS) throw new RequestError(409,`最多保留 ${MAX_CONNECTIONS} 个连接，请先移除不用的记录。`);
    if([...connections.values()].some(r=>r.view.providerId===body.providerId&&r.view.name===body.name.trim()&&r.view.environment===body.environment)) throw new RequestError(409,'同一平台和环境已有此名称，请使用不同的账户名称。');
    const record={credentials,tokenCache:null,lastAttempt:0,view:{id:randomUUID(),providerId:provider.id,name:body.name.trim(),environment:body.environment,accountMasked:mask(body.accountNumber?.trim()),status:'pending',lastSync:null,error:null,balances:[],transactions:[],warnings:[],syncDays:30,autoSync:provider.ready&&body.autoSync===true,createdAt:clock().toISOString()}};
    connections.set(record.view.id,record);
    if(provider.ready) await sync(record);
    return view(record);
  }
  function find(id) {
    const record=connections.get(id);
    if(!record) throw new RequestError(404,'连接不存在或本机服务已重启，请重新添加。');
    return record;
  }
  async function tick() {
    for(const record of connections.values()) {
      if(record.view.autoSync&&!running.has(record.view.id)&&clock().getTime()-(record.lastAttempt||0)>=AUTO_SYNC_MS) await sync(record).catch(()=>{});
    }
  }
  const timer=schedule?setInterval(()=>void tick(),60000):null;
  timer?.unref();

  async function readBody(req) {
    if(!req.headers['content-type']?.startsWith('application/json')) throw new RequestError(415,'请求必须使用 JSON 格式。');
    const chunks=[];let bytes=0;
    for await(const chunk of req){bytes+=chunk.length;if(bytes>16384) throw new RequestError(413,'接入资料过大。');chunks.push(chunk);}
    try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new RequestError(400,'接入资料格式无效。');}
  }
  function safeRequest(req) {
    const host=req.headers.host;
    const port=req.socket.localPort;
    if(![`127.0.0.1:${port}`,`localhost:${port}`,`[::1]:${port}`].includes(host)) return false;
    if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return false;
    if(req.headers['x-banking-request']!=='1') return false;
    if(req.headers.origin && req.headers.origin!==`http://${host}`) return false;
    return req.headers['sec-fetch-site']!=='cross-site';
  }
  function send(res,status,body) {
    res.statusCode=status;
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.end(JSON.stringify(body));
  }
  async function handle(req,res,next) {
    const path=(req.url||'').split('?')[0];
    if(!path.startsWith('/api/banking/')) {next();return;}
    if(!safeRequest(req)){send(res,403,{error:'仅允许从本机财务页面访问账户服务。'});return;}
    try {
      if(req.method==='GET'&&path==='/api/banking/state'){send(res,200,state());return;}
      if(req.method==='POST'&&path==='/api/banking/connections'){send(res,201,{connection:await create(await readBody(req))});return;}
      const route=path.match(/^\/api\/banking\/connections\/([0-9a-f-]+)(\/sync)?$/);
      if(!route) throw new RequestError(404,'接口不存在。');
      const record=find(route[1]);
      if(route[2]&&req.method==='POST'){send(res,200,{connection:await sync(record)});return;}
      if(!route[2]&&req.method==='DELETE'){
        if(running.has(record.view.id)) throw new RequestError(409,'正在同步，请完成后再移除。');
        record.credentials={};record.tokenCache=null;connections.delete(record.view.id);send(res,200,{ok:true});return;
      }
      if(!route[2]&&req.method==='PATCH'){
        const body=await readBody(req);
        if(!body||typeof body.autoSync!=='boolean') throw new RequestError(400,'自动同步设置无效。');
        if(!providers.find(p=>p.id===record.view.providerId)?.ready) throw new RequestError(409,'该渠道尚未完成接口接入。');
        record.view.autoSync=body.autoSync;send(res,200,{connection:view(record)});return;
      }
      throw new RequestError(405,'不支持此操作。');
    }catch(e){send(res,e.status||500,{error:e instanceof RequestError?e.message:'本机账户服务发生错误，请稍后重试。'});}
  }
  return {handle,state,create,sync:id=>sync(find(id)),tick,close:()=>{if(timer)clearInterval(timer);connections.clear();}};
}

export function bankingPlugin() {
  const attach=server=>{
    const service=createBankingService();
    server.middlewares.use((req,res,next)=>void service.handle(req,res,next));
    server.httpServer?.once('close',()=>service.close());
  };
  return {name:'local-corporate-account-readonly',configureServer:attach,configurePreviewServer:attach};
}
