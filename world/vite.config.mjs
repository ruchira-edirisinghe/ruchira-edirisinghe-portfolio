import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://ruchiraedirisinghe.vercel.app').replace(/\/+$/, '');
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

// The 3D world is one page, kept apart from the website: it is built after the
// website and placed at the root of out/. While developing, everything that is
// not the 3D page comes from the website's own dev server.
export default defineConfig({
  root: import.meta.dirname,
  base: `${basePath}/`,
  define: { 'process.env.NEXT_PUBLIC_BASE_PATH': JSON.stringify(basePath) },
  publicDir: '../public',
  resolve: { alias: { '@': resolve(import.meta.dirname, '..') } },
  build: { outDir: '../out', emptyOutDir: false, copyPublicDir: false, assetsDir: 'world/code', chunkSizeWarningLimit: 900, target: 'es2022' },
  server: { port: 4321, strictPort: true, fs: { allow: ['..'] }, proxy: { '^/(home|about|experience|projects|contact|links|coming-soon|errors|_next)(/|$)': 'http://localhost:3000' } },
  plugins: [{ name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE%', site) }],
});
