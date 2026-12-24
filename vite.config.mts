import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const siteRouteManifest = JSON.parse(
  fs.readFileSync(path.resolve(root, 'shared/site-routes.json'), 'utf8'),
);
const siteDefaultTitle = siteRouteManifest.routes.find((route: { id: string }) => route.id === 'home')?.title;
if (typeof siteDefaultTitle !== 'string' || !siteDefaultTitle.trim()) {
  throw new Error('The shared site route manifest must define the home page title.');
}

export default defineConfig({
  root,
  base: '/',
  publicDir: path.resolve(root, 'public'),
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(root, 'src') },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:5000', changeOrigin: true },
      '/health': { target: 'http://127.0.0.1:5000', changeOrigin: true },
    },
  },
  preview: { host: '0.0.0.0', port: 4173, strictPort: true },
  build: {
    rollupOptions: { input: { main: path.resolve(root, 'index.html') } },
    outDir: path.resolve(root, 'dist/site'),
    emptyOutDir: true,
    manifest: true,
    sourcemap: false,
    target: ['safari14','ios14','chrome80','firefox74','edge80'],
    cssTarget: ['safari14','ios14','chrome80','firefox74','edge80'],
    assetsDir: 'assets',
    assetsInlineLimit: 0,
  },
});
