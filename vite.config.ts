import {expenseImportPlugin} from './server/expense-import.mjs';
import {orderImportPlugin} from './server/order-import.mjs';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {bankingPlugin} from './server/banking.mjs';
import {tiktokPlugin} from './server/tiktok-reports.mjs';
export default defineConfig({
 base:'./',plugins:[react(),bankingPlugin(),tiktokPlugin(),expenseImportPlugin(),orderImportPlugin()],
 server:{
  watch:{ignored:['**/.local/**']},
  fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.local/**']},
 },
});
