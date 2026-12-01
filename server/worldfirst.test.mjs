import test from 'node:test';
import assert from 'node:assert/strict';
import {syncWorldFirst} from './worldfirst.mjs';
import {createBankingService} from './banking.mjs';

const record = () => ({view:{environment:'production'},credentials:{apiKey:'fixture-only-secret',gateway:'open-sea.worldfirst.com'}});
const result = extra => ({result:{resultStatus:'S',resultCode:'SUCCESS'},...extra});
const reply = data => ({ok:true,status:200,json:async()=>data});
const balance = (currency,value) => ({currency,balanceType:'NORMAL_BALANCE',availableAmount:{currency,value}});
const row = (id,currency,value) => ({id,transactedAt:'2026-11-29T10:00:00+08:00',transactionType:'TRANSFER',transactionAmount:{currency,value}});
const now = new Date('2026-11-30T00:00:00Z');

test('service routes WorldFirst reads and blocks unassigned hosts and unsupported environments before fetching',async()=>{
 let calls=0;
 const service=createBankingService({schedule:false,clock:()=>now,fetcher:async(url)=>{
  calls++;
  assert.equal(new URL(url).host,'open-sea.worldfirst.com');
  return reply(result(url.endsWith('/query')?{balances:[balance('USD',123)]}:{items:[],nextCursor:null}));
 }});
 try {
  const input={providerId:'worldfirst',name:'WF fixture',environment:'production',credentials:record().credentials,autoSync:false};
  await assert.rejects(service.create({...input,environment:'sandbox'}),/不支持/);
  await assert.rejects(service.create({...input,credentials:{...input.credentials,gateway:'attacker.test'}}),/官方网关/);
  assert.equal(calls,0);
  const connected=await service.create(input);
  assert.equal(connected.status,'connected');assert.equal(connected.balances[0].amount,'1.23');assert.equal(calls,2);
  assert.doesNotMatch(JSON.stringify(service.state()),/fixture-only-secret/);
 }finally{service.close()}
});

test('uses fixed read endpoints, exact minor units, cursor pagination and deduplication',async()=>{
  const calls=[];
  const fixtures=[
    result({balances:[balance('USD','90071992547409931234'),balance('JPY',123),balance('BHD',1234)]}),
    result({items:[row('a','USD',-125),row('b','JPY',456)],nextCursor:'opaque-cursor'}),
    result({items:[row('a','USD',-125),row('c','BHD',-1234)],nextCursor:null}),
  ];
  const actual=await syncWorldFirst(record(),async(url,options)=>{calls.push({url,options});return reply(fixtures.shift());},now);
  assert.deepEqual(actual.balances.map(b=>b.amount),['900719925474099312.34','123','1.234']);
  assert.deepEqual(actual.transactions.map(t=>t.amount),['-1.25','456','-1.234']);
  assert.equal(actual.transactions.length,3);
  assert.deepEqual(actual.warnings,[]);
  assert.deepEqual(calls.map(c=>new URL(c.url).pathname),['/api/open/v1/balances/query','/api/open/v1/statements/list','/api/open/v1/statements/list']);
  for (const {url,options} of calls) {
    assert.equal(new URL(url).host,'open-sea.worldfirst.com');assert.equal(options.method,'POST');assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer fixture-only-secret');assert.ok(options.signal);
  }
  assert.deepEqual(JSON.parse(calls[1].options.body),{limit:100,fromTransactAt:'2026-10-31T00:00:00.000Z',toTransactAt:'2026-11-30T00:00:00.000Z'});
  assert.equal(JSON.parse(calls[2].options.body).cursor,'opaque-cursor');
});

test('rejects unverified gateway and sandbox before credentials can leave',async()=>{
  let calls=0;
  const fetcher=async()=>{calls++;throw new Error('should not call');};
  for(const gateway of ['evil.test','open-sea.worldfirst.com.evil.test','https://open-sea.worldfirst.com','open-sea.worldfirst.com:443']) {
    const input=record();input.credentials.gateway=gateway;
    await assert.rejects(syncWorldFirst(input,fetcher,now),/官方网关/);
  }
  const input=record();input.view.environment='sandbox';
  await assert.rejects(syncWorldFirst(input,fetcher,now),/仅支持正式环境/);
  assert.equal(calls,0);
});

test('preserves balance with explicit partial warning when statement permission is absent',async()=>{
  let calls=0;
  const actual=await syncWorldFirst(record(),async()=>reply(++calls===1?result({balances:[balance('USD',123)]}):{result:{resultStatus:'F',resultCode:'AUTHORIZATION_NOT_EXIST',resultMessage:'fixture-only-secret UPSTREAM SENSITIVE'}}),now);
  assert.equal(actual.balances[0].amount,'1.23');assert.equal(actual.transactions.length,0);
  assert.match(actual.warnings[0],/接口权限/);
  assert.doesNotMatch(JSON.stringify(actual),/fixture-only-secret|SENSITIVE/);
});

test('rejects malformed balances and unsafe numeric values rather than rounding or reporting zero',async()=>{
  for(const value of [9007199254740992,1.25,'1.25',null,undefined,'NaN']) {
    await assert.rejects(syncWorldFirst(record(),async()=>reply(result({balances:[balance('USD',value)]})),now),/格式/);
  }
  await assert.rejects(syncWorldFirst(record(),async()=>reply(result({balances:null})),now),/格式/);
});

test('stops repeating cursors with partial warning and never leaks thrown network details',async()=>{
  let calls=0;
  const actual=await syncWorldFirst(record(),async()=>reply(++calls===1?result({balances:[]}):result({items:[row('a','USD',100)],nextCursor:'same'})),now);
  assert.equal(calls,3);assert.equal(actual.transactions.length,1);assert.match(actual.warnings[0],/重复/);
  await assert.rejects(syncWorldFirst(record(),async()=>{throw new Error('fixture-only-secret');},now),error=>!error.message.includes('fixture-only-secret'));
});

test('bounded pagination warns at 10000 records',async()=>{
  let calls=0;
  const actual=await syncWorldFirst(record(),async()=>{
    const page=calls++;
    return reply(page===0?result({balances:[]}):result({items:Array.from({length:100},(_,i)=>row(`${page}-${i}`,'USD',i)),nextCursor:`cursor-${page}`}));
  },now);
  assert.equal(calls,101);assert.equal(actual.transactions.length,10000);assert.match(actual.warnings[0],/上限/);
});
