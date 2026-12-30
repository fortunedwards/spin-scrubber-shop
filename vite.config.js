import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  root: 'client',
  envDir: '..',
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' }, fs: { allow: ['..'] } },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: { input: { storefront: resolve(process.cwd(), 'client/index.html'), admin: resolve(process.cwd(), 'client/admin.html') } },
  },
});
