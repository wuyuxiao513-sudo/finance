import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer, request} from 'node:http';
import {createBankingService, syncWise, syncAirwallex} from './banking.mjs';

const NOW = new Date('2026-11-30T08:00:00.000Z');
const json = (body, status=200) => new Response(JSON.stringify(body), {status,headers:{'Content-Type':'application/json'}});
const wiseRecord = (environment='production') => ({view:{environment},credentials:{profileId:'12345',token:'test-wise-token'}});
const awRecord = () => ({view:{environment:'sandbox'},credentials:{clientId:'test-client',apiKey:'test-api-key',accountId:'test-account'}});
const wiseBalance = {id:101,currency:'USD',amount:{value:125.45}};
const wiseInput = overrides => ({providerId:'wise',name:'Test business',environment:'sandbox',credentials:{profileId:'12345',token:'test-wise-token'},autoSync:true,...overrides});
const pendingInput = overrides => ({providerId:'cib',name:'Pending business',environment:'production',autoSync:true,...overrides});
const awTransaction = (id,amount,day=29) => ({id,amount,currency:'USD',posted_at:`2026-11-${day}T08:00:00Z`,description:'Test transaction'});

function emptyWiseFetch(counter={calls:0}) {
  return async url => {
    counter.calls++;
    return json(new URL(url).pathname.endsWith('/balances') ? [wiseBalance] : {transactions:[]});
  };
}

test('Wise uses the documented authenticated read endpoints and retains signed transaction amounts', async () => {
  const calls=[];
  const result=await syncWise(wiseRecord(),async (url,options)=>{
    calls.push({url:new URL(url),options});
    return json(calls.length===1?[wiseBalance]:{transactions:[
      {referenceNumber:'deposit-1',date:'2026-11-28T07:00:00Z',amount:{value:30.05,currency:'USD'},details:{description:'Incoming funds'}},
      {referenceNumber:'debit-1',date:'2026-11-29T07:00:00Z',amount:{value:-9.75,currency:'USD'},details:{description:'Outgoing funds'}},
      // A reference may cover multiple statement lines and must not collapse the fee.
      {referenceNumber:'debit-1',date:'2026-11-29T07:00:00Z',amount:{value:-0.25,currency:'USD'},details:{description:'Fee'}},
    ]});
  },NOW);
  assert.equal(calls[0].url.origin,'https://api.wise.com');
  assert.equal(calls[0].url.pathname,'/2026Q4/profiles/12345/balances');
  assert.equal(calls[0].url.searchParams.get('types'),'STANDARD,SAVINGS');
  assert.equal(calls[1].url.pathname,'/2026Q4/profiles/12345/balance-statements/101/statement.json');
  assert.equal(calls[1].url.searchParams.get('currency'),'USD');
  assert.equal(calls[1].url.searchParams.get('intervalStart'),'2026-10-31T08:00:00.000Z');
  assert.equal(calls[1].url.searchParams.get('intervalEnd'),NOW.toISOString());
  assert.equal(calls[1].url.searchParams.get('type'),'COMPACT');
  for(const call of calls) {
    assert.equal(call.options.headers.Authorization,'Bearer test-wise-token');
    assert.equal(call.options.redirect,'error');
    assert.ok(call.options.signal instanceof AbortSignal);
    assert.equal(call.options.method,undefined);
    assert.match(call.options.headers['X-External-Correlation-Id'],/^[0-9a-f-]{36}$/);
  }
  assert.deepEqual(result.balances,[{id:'101',currency:'USD',amount:'125.45'}]);
  assert.deepEqual(result.transactions.map(t=>t.amount),['-9.75','-0.25','30.05']);
  assert.equal(new Set(result.transactions.map(t=>t.id)).size,3);
  assert.deepEqual(result.warnings,[]);
});

test('Wise statement permission denial is partial, with balances preserved and upstream body redacted', async () => {
  const result=await syncWise(wiseRecord('sandbox'),async url=>{
    assert.equal(new URL(url).origin,'https://api.wise-sandbox.com');
    return new URL(url).pathname.endsWith('/balances')?json([wiseBalance]):json({error:'sensitive-upstream-body'},403);
  },NOW);
  assert.equal(result.balances.length,1);
  assert.deepEqual(result.transactions,[]);
  assert.equal(result.warnings.length,1);
  assert.match(result.warnings[0],/Wise.*注册地区/);
  assert.ok(!JSON.stringify(result).includes('sensitive-upstream-body'));
});

test('Wise rejects malformed balances rather than fabricating zero values', async () => {
  await assert.rejects(syncWise(wiseRecord(),async()=>json([{...wiseBalance,amount:{}}]),NOW));
  await assert.rejects(syncWise(wiseRecord(),async()=>json({balances:[]}),NOW),/有效余额列表/);
});

test('Airwallex reuses a valid token, limits to cash balances and follows opaque pagination without duplicates', async () => {
  const record=awRecord(),calls=[];
  const fetcher=async (url,options)=>{
    const u=new URL(url);calls.push({u,options});
    assert.equal(u.origin,'https://api.sandbox.airwallex.com');
    if(u.pathname.endsWith('/login')) {
      assert.equal(options.method,'POST');
      assert.equal(options.headers['x-api-key'],'test-api-key');
      assert.equal(options.headers['x-client-id'],'test-client');
      assert.equal(options.headers['x-login-as'],'test-account');
      return json({token:'mock-access-token',expires_at:'2026-11-30T08:30:00Z'},201);
    }
    assert.equal(options.headers.Authorization,'Bearer mock-access-token');
    assert.equal(options.method,undefined);
    assert.equal(u.searchParams.get('account_type'),'cash');
    if(u.pathname.endsWith('/current')) return json([
      {account_type:'cash',currency:'USD',available_amount:100,total_amount:150},
      {account_type:'credit',currency:'USD',available_amount:2000},
    ]);
    assert.equal(u.pathname,'/api/v1/balances/history');
    assert.equal(u.searchParams.get('from_post_at'),'2026-10-31T08:00:00.000Z');
    assert.equal(u.searchParams.get('to_post_at'),NOW.toISOString());
    if(u.searchParams.get('page')==='0') return json({items:[awTransaction('a',50,28)],has_more:true,page_after:'opaque +/=cursor'});
    assert.equal(u.searchParams.get('page'),'opaque +/=cursor');
    return json({items:[awTransaction('a',50,28),awTransaction('b',-5)],has_more:false});
  };
  const first=await syncAirwallex(record,fetcher,NOW);
  const second=await syncAirwallex(record,fetcher,NOW);
  assert.deepEqual(first.balances,[{id:'cash-USD',currency:'USD',amount:'100'}]);
  assert.deepEqual(first.transactions.map(t=>[t.id,t.amount]),[['b','-5'],['a','50']]);
  assert.deepEqual(first.warnings,[]);
  assert.deepEqual(first,second);
  assert.equal(calls.filter(c=>c.u.pathname.endsWith('/login')).length,1);
});

test('Airwallex refreshes expired cached tokens', async () => {
  const record=awRecord();record.tokenCache={token:'expired',expiresAt:NOW.getTime()-1};
  let loginCount=0;
  await syncAirwallex(record,async (url,options)=>{
    if(url.includes('/login')) {loginCount++;return json({token:'new-token',expires_at:'2026-11-30T08:30:00Z'},201);}
    assert.equal(options.headers.Authorization,'Bearer new-token');
    return json(url.includes('/current')?[]:{items:[],has_more:false});
  },NOW);
  assert.equal(loginCount,1);
});

test('Airwallex reports malformed or repeated pagination as partial and terminates', async t => {
  for(const [label,page] of [
    ['missing cursor',{items:[awTransaction('a',5)],has_more:true}],
    ['repeated cursor',{items:[awTransaction('a',5)],has_more:true,page_after:'0'}],
    ['malformed page',{items:'not-an-array',has_more:false}],
  ]) await t.test(label,async()=>{
    const record=awRecord();record.tokenCache={token:'cached',expiresAt:NOW.getTime()+1800000};
    let historyCalls=0;
    const result=await syncAirwallex(record,async url=>{
      if(url.includes('/current')) return json([{currency:'USD',available_amount:20}]);
      historyCalls++;return json(page);
    },NOW);
    assert.equal(historyCalls,1);
    assert.equal(result.balances.length,1);
    assert.equal(result.warnings.length,1);
    assert.match(result.warnings[0],/未完整读取/);
  });
});

test('Service validates required credentials and refuses unsafe Profile IDs before making requests', async t => {
  let fetchCalls=0;
  const service=createBankingService({schedule:false,fetcher:async()=>{fetchCalls++;throw new Error('must not be called');}});
  t.after(()=>service.close());
  for(const input of [
    wiseInput({credentials:{profileId:'12345'}}),
    wiseInput({credentials:{profileId:'../../other-profile',token:'test'}}),
    wiseInput({credentials:{profileId:'12345',token:'test\r\nInjected: yes'}}),
    wiseInput({environment:'unknown'}),
    wiseInput({name:''}),
  ]) await assert.rejects(service.create(input),e=>e.status===400);
  assert.equal(fetchCalls,0);
  assert.deepEqual(service.state().connections,[]);
});

test('Unimplemented providers remain pending, cannot sync, and never collect arbitrary credentials', async t => {
  let fetchCalls=0;
  const service=createBankingService({schedule:false,fetcher:async()=>{fetchCalls++;throw new Error('unexpected request');}});
  t.after(()=>service.close());
  for(const providerId of ['cib','payoneer','lianlian']) {
  const connection=await service.create(pendingInput({providerId,accountNumber:'1234567890123456',credentials:{password:'do-not-retain-me'}}));
  assert.equal(connection.status,'pending');
  assert.equal(connection.autoSync,false);
  assert.equal(connection.lastSync,null);
  assert.deepEqual(connection.balances,[]);
  assert.deepEqual(connection.transactions,[]);
  assert.equal(connection.accountMasked,'**** 3456');
  assert.ok(!JSON.stringify(service.state()).includes('do-not-retain-me'));
  assert.ok(!JSON.stringify(service.state()).includes('1234567890123456'));
  await assert.rejects(service.sync(connection.id),e=>e.status===409);
  }
  await service.tick();
  assert.equal(fetchCalls,0);
});

test('Service initially reads, throttles rapid syncs, automatically refreshes after 15 minutes, and keeps secrets private', async t => {
  let time=NOW.getTime();const counter={calls:0};
  const service=createBankingService({schedule:false,clock:()=>new Date(time),fetcher:emptyWiseFetch(counter)});
  t.after(()=>service.close());
  const connection=await service.create(wiseInput({accountNumber:'9876543210123456'}));
  assert.equal(connection.status,'connected');
  assert.equal(connection.lastSync,NOW.toISOString());
  assert.equal(counter.calls,2);
  await assert.rejects(service.sync(connection.id),e=>e.status===429);
  time+=14*60000;await service.tick();assert.equal(counter.calls,2);
  time+=60000;await service.tick();assert.equal(counter.calls,4);
  const state=service.state(),serialized=JSON.stringify(state);
  assert.equal(state.storage,'memory');
  assert.equal(state.autoSyncMinutes,15);
  assert.equal(state.connections[0].accountMasked,'**** 3456');
  assert.ok(!serialized.includes('test-wise-token'));
  assert.ok(!serialized.includes('9876543210123456'));
  assert.equal(state.connections[0].credentials,undefined);
  assert.equal(state.connections[0].lastSync,new Date(time).toISOString());
  state.connections[0].name='mutated externally';
  assert.equal(service.state().connections[0].name,'Test business');
});

test('Failed authorization never reports connected and does not reveal response bodies', async t => {
  const service=createBankingService({schedule:false,fetcher:async()=>json({token:'upstream-secret'},401)});
  t.after(()=>service.close());
  const result=await service.create(wiseInput());
  assert.equal(result.status,'error');
  assert.equal(result.lastSync,null);
  assert.deepEqual(result.balances,[]);
  assert.match(result.error,/无效或已过期/);
  assert.ok(!JSON.stringify(service.state()).includes('upstream-secret'));
});

test('Service marks balance-only permission results as partial rather than fully connected', async t => {
  const service=createBankingService({schedule:false,clock:()=>NOW,fetcher:async url=>new URL(url).pathname.endsWith('/balances')?json([wiseBalance]):json({},403)});
  t.after(()=>service.close());
  const result=await service.create(wiseInput());
  assert.equal(result.status,'partial');
  assert.equal(result.lastSync,NOW.toISOString());
  assert.equal(result.balances.length,1);
  assert.equal(result.transactions.length,0);
  assert.equal(result.warnings.length,1);
});

test('Concurrent sync requests share one upstream read and expose an in-progress state', async t => {
  let releaseBalance,calls=0;
  const waiting=new Promise(resolve=>{releaseBalance=resolve;});
  const service=createBankingService({schedule:false,clock:()=>NOW,fetcher:async url=>{
    calls++;
    if(new URL(url).pathname.endsWith('/balances')) {await waiting;return json([wiseBalance]);}
    return json({transactions:[]});
  }});
  t.after(()=>service.close());
  const creating=service.create(wiseInput());
  const inProgress=service.state().connections[0];
  assert.equal(inProgress.status,'syncing');
  const syncing=service.sync(inProgress.id);
  releaseBalance();
  const [created,synced]=await Promise.all([creating,syncing]);
  assert.equal(created.status,'connected');
  assert.deepEqual(created,synced);
  assert.equal(calls,2);
});

test('Service preserves the prior successful snapshot and timestamp after a later upstream failure', async t => {
  let time=NOW.getTime(),failing=false;
  const service=createBankingService({schedule:false,clock:()=>new Date(time),fetcher:async url=>failing?json({},503):emptyWiseFetch()(url)});
  t.after(()=>service.close());
  const first=await service.create(wiseInput());
  failing=true;time+=11000;
  const second=await service.sync(first.id);
  assert.equal(second.status,'error');
  assert.equal(second.lastSync,first.lastSync);
  assert.deepEqual(second.balances,first.balances);
  assert.match(second.error,/503/);
});

async function localServer(t) {
  const service=createBankingService({schedule:false,clock:()=>NOW,fetcher:emptyWiseFetch()});
  const server=createServer((req,res)=>void service.handle(req,res,()=>{res.statusCode=404;res.end('{}');}));
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  t.after(async()=>{service.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
  const port=server.address().port;
  const call=({method='GET',path='/api/banking/state',headers={},body}={})=>new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port,method,path,headers:{'X-Banking-Request':'1',...headers}},res=>{
      let text='';res.setEncoding('utf8');res.on('data',chunk=>text+=chunk);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:JSON.parse(text)}));
    });
    req.on('error',reject);req.end(body);
  });
  return {call,port,service};
}

test('HTTP API enforces exact local Host and same Origin plus application header before exposing state', async t => {
  const {call,port}=await localServer(t);
  const good=await call({headers:{Origin:`http://127.0.0.1:${port}`}});
  assert.equal(good.status,200);
  assert.equal(good.headers['cache-control'],'no-store');
  assert.equal(good.headers['x-content-type-options'],'nosniff');
  assert.equal(good.body.providers.length,9);
  for(const headers of [
    {'X-Banking-Request':''},
    {Host:`evil.example:${port}`},
    {Host:'127.0.0.1:9999'},
    {Origin:'https://evil.example'},
    {'Sec-Fetch-Site':'cross-site'},
    {Origin:`http://localhost:${port}`},
  ]) assert.equal((await call({headers})).status,403);
  assert.equal((await call({headers:{Host:`localhost:${port}`,Origin:`http://localhost:${port}`}})).status,200);
});

test('HTTP mutations validate JSON, leave unsupported channels pending, and clear records on removal', async t => {
  const {call}=await localServer(t);
  assert.equal((await call({method:'POST',path:'/api/banking/connections',body:'{}'})).status,415);
  assert.equal((await call({method:'POST',path:'/api/banking/connections',headers:{'Content-Type':'application/json'},body:'broken json'})).status,400);
  const created=await call({method:'POST',path:'/api/banking/connections',headers:{'Content-Type':'application/json'},body:JSON.stringify(pendingInput())});
  assert.equal(created.status,201);assert.equal(created.body.connection.status,'pending');
  const path='/api/banking/connections/'+created.body.connection.id;
  assert.equal((await call({method:'POST',path:path+'/sync'})).status,409);
  assert.equal((await call({method:'PATCH',path,headers:{'Content-Type':'application/json'},body:JSON.stringify({autoSync:true})})).status,409);
  assert.equal((await call({method:'DELETE',path})).status,200);
  assert.deepEqual((await call()).body.connections,[]);
  assert.equal((await call({method:'DELETE',path})).status,404);
});

test('HTTP guard rejects non-loopback peers even with correct local-looking headers', async () => {
  const service=createBankingService({schedule:false});
  let code,body;
  const response={set statusCode(value){code=value;},setHeader(){},end(value){body=JSON.parse(value);}};
  await service.handle({url:'/api/banking/state',headers:{host:'127.0.0.1:5174','x-banking-request':'1'},socket:{localPort:5174,remoteAddress:'192.168.1.20'}},response,()=>assert.fail('must not pass to next middleware'));
  assert.equal(code,403);assert.ok(body.error);assert.equal(body.connections,undefined);
  service.close();
});
