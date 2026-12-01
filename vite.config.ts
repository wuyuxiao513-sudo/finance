import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {bankingPlugin} from './server/banking.mjs';
export default defineConfig({base:'./',plugins:[react(),bankingPlugin()]});
