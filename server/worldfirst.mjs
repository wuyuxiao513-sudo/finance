// WorldFirst Enhanced API, read-only operations only.
// These official hosts must match the host assigned in the user's Developer Center.
// Existing RSA integrations and other assigned hosts require separate integration.
export const WORLDFIRST_GATEWAYS = Object.freeze([
  'open-sea.worldfirst.com',
  'open-eu.worldfirst.com',
  'open-na.worldfirst.com',
]);

const MAX_ROWS = 10000;
const MAX_PAGES = 100;
const CURRENCIES = new Set(Intl.supportedValuesOf('currency'));
const formatError = () => new Error('万里汇返回的数据格式不完整，已停止本次读取。');
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function currencyCode(value) {
  if (typeof value !== 'string' || !CURRENCIES.has(value)) throw formatError();
  return value;
}

// WorldFirst Amount.value uses the currency's minor unit; never convert through float.
function money(amount, expectedCurrency) {
  if (!object(amount) || currencyCode(amount.currency) !== expectedCurrency) throw formatError();
  const raw = amount.value;
  if (typeof raw === 'number' ? !Number.isSafeInteger(raw) : typeof raw !== 'string' || !/^-?\d{1,40}$/.test(raw)) throw formatError();
  const value = BigInt(raw);
  const digits = new Intl.NumberFormat('en', {style:'currency',currency:expectedCurrency}).resolvedOptions().maximumFractionDigits;
  const absolute = (value < 0n ? -value : value).toString().padStart(digits + 1,'0');
  return (value < 0n ? '-' : '') + (digits ? absolute.slice(0,-digits) + '.' + absolute.slice(-digits) : absolute);
}

function identifier(value) {
  if (typeof value !== 'string' || !value || value.length > 200) throw formatError();
  return value;
}

function transaction(item) {
  if (!object(item)) throw formatError();
  const id = identifier(item.id);
  const currency = currencyCode(item.transactionAmount?.currency);
  if (typeof item.transactedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(item.transactedAt) || !Number.isFinite(Date.parse(item.transactedAt))) throw formatError();
  const names = [item.fundFlowDetail?.payerInfo?.name,item.fundFlowDetail?.beneficiaryInfo?.name]
    .filter(name => typeof name === 'string' && name.trim()).map(name=>name.slice(0,120));
  const kind = typeof item.transactionType === 'string' ? item.transactionType.slice(0,80) : '账户变动';
  return {id,date:new Date(item.transactedAt).toISOString(),description:[kind,names.join(' → ')].filter(Boolean).join(' · '),amount:money(item.transactionAmount,currency),currency};
}

function failure(status, resultCode) {
  if (status === 401 || ['ACCESS_TOKEN_EXPIRED','ACCESS_TOKEN_INVALID','INVALID_ACCESS_TOKEN','INVALID_API_KEY'].includes(resultCode)) return new Error('万里汇授权凭证无效或已过期，请核对正式环境 API Key。');
  if (status === 403 || ['CONTRACT_CHECK_FAIL','AUTHORIZATION_NOT_EXIST','PERMISSION_DENIED','ACCESS_DENIED'].includes(resultCode)) return new Error('万里汇尚未允许此项查询，请核实应用接口权限、企业账户授权与签约范围。');
  if (status === 429) return new Error('万里汇请求过于频繁，请稍后同步。');
  return new Error('万里汇查询未成功，请核对后台分配的网关、API 版本和应用权限。');
}

export async function syncWorldFirst(record, fetcher=fetch, now=new Date()) {
  if (record?.view?.environment !== 'production') throw new Error('万里汇当前连接仅支持正式环境；测试环境需按平台分配的网关单独联调。');
  const c = record.credentials;
  if (!object(c) || !WORLDFIRST_GATEWAYS.includes(c.gateway)) throw new Error('请选择与万里汇开发者中心分配信息完全一致的官方网关；其他网关需先确认。');
  if (typeof c.apiKey !== 'string' || !c.apiKey.trim() || c.apiKey.length > 4096 || /[\r\n]/.test(c.apiKey)) throw new Error('请填写有效的万里汇 Enhanced API Key。');
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('本机时间无效，无法读取万里汇对账单。');
  const request = async (path,body) => {
    let response;
    try {
      response = await fetcher(`https://${c.gateway}${path}`,{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
        headers:{Authorization:`Bearer ${c.apiKey}`,'Content-Type':'application/json; charset=UTF-8'},
        body:JSON.stringify(body),
      });
    } catch { throw new Error('无法连接万里汇，请检查网络及后台分配的网关。'); }
    if (!response.ok) throw failure(response.status);
    let data;
    try { data = await response.json(); } catch { throw formatError(); }
    if (!object(data) || !object(data.result) || typeof data.result.resultStatus !== 'string' || typeof data.result.resultCode !== 'string') throw formatError();
    if (data.result.resultStatus !== 'S' || data.result.resultCode !== 'SUCCESS') throw failure(response.status,data.result.resultCode);
    return data;
  };

  const snapshot = await request('/api/open/v1/balances/query',{});
  if (!Array.isArray(snapshot.balances) || snapshot.balances.length > 500) throw formatError();
  const balanceIds = new Set();
  const balances = snapshot.balances.map(item => {
    if (!object(item) || item.balanceType !== 'NORMAL_BALANCE') throw formatError();
    const currency = currencyCode(item.currency);
    const id = `NORMAL_BALANCE-${currency}`;
    if (balanceIds.has(id)) throw formatError();
    balanceIds.add(id);
    return {id,currency,amount:money(item.availableAmount,currency)};
  });

  const warnings = [], rows = new Map(), seenCursors = new Set();
  const range = {limit:100,fromTransactAt:new Date(now.getTime()-30*86400000).toISOString(),toTransactAt:now.toISOString()};
  let cursor;
  try {
    for (let pageNumber=0;pageNumber<MAX_PAGES;pageNumber++) {
      const page = await request('/api/open/v1/statements/list',{...range,...(cursor ? {cursor} : {})});
      if (!Array.isArray(page.items) || page.items.length > 100) throw formatError();
      if (page.nextCursor !== null && page.nextCursor !== undefined && (typeof page.nextCursor !== 'string' || page.nextCursor.length > 8192)) throw formatError();
      // Validate the complete page before accepting any of its rows.
      const items = page.items.map(transaction);
      for (const item of items) rows.set(item.id,item);
      if (!page.nextCursor) break;
      if (seenCursors.has(page.nextCursor)) throw new Error('万里汇返回了重复的分页标识，部分流水尚未读取。');
      if (rows.size >= MAX_ROWS || pageNumber + 1 === MAX_PAGES) {
        warnings.push(`万里汇流水达到本次读取上限，已读取 ${rows.size} 条，仍有记录待读取。`);
        break;
      }
      seenCursors.add(page.nextCursor);
      cursor = page.nextCursor;
    }
  } catch (error) {
    // All errors above are fixed local messages. Never expose upstream error bodies.
    warnings.push('万里汇对账单未完整读取：'+error.message);
  }
  return {balances,transactions:[...rows.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,MAX_ROWS),warnings};
}
