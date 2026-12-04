import {mergeDemoShopFees} from './shopMetrics';

async function readSnapshot<T>(name: string, signal?: AbortSignal): Promise<T> {
 const response = await fetch(`./demo/${name}.json`, {signal});
 if (!response.ok) throw new Error('示例数据读取失败，请刷新后重试');
 return response.json();
}

const financePages = new Set([
 'profit', 'enterprise', 'reimbursement', 'cashflow', 'accounts',
 'cashflow_plan', 'cashflow_ledger', 'cashflow_payables',
]);

export async function loadDemoReport<T>(page: string, store: string, period: string, signal: AbortSignal): Promise<T> {
 const stores = await readSnapshot<string[]>('stores', signal);
 const profile = page === 'receipt_forecast' ? 'forecast' : financePages.has(page) ? 'finance' : 'store';
 return readSnapshot<T>(`${profile}-${Math.max(stores.indexOf(store), 0)}-${period}`, signal);
}

export function loadDemoPayments<T>(): Promise<T> {
 return readSnapshot<T>('payments');
}

export async function loadShopDemoReport(signal: AbortSignal) {
 const [report,fees]=await Promise.all([
  loadDemoReport<any>('business','','all',signal),
  readSnapshot<any>('shop-fees',signal),
 ]);
 return mergeDemoShopFees(report,fees);
}
