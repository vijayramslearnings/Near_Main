import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const mapsApiKey = env.VITE_GOOGLE_MAPS_API_KEY || '';
  const apiBaseUrl = (env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');
  const adminUrl = (env.VITE_ADMIN_URL || (mode === 'production' ? '/admin' : 'http://localhost:5173')).replace(/\/+$/, '');
  const proxyTarget = env.VITE_PROXY_TARGET || 'http://localhost:5050';

  return {
    plugins: [
      react(),
      tailwindcss(),
      // Injects runtime config (Maps key, API base, Admin URL) into preview/build HTML
      // while keeping script.js plain static JavaScript.
      {
        name: 'inject-preview-maps-key',
        transformIndexHtml(html: string) {
          const lines: string[] = [];
          if (mapsApiKey) {
            lines.push(`window.__GOOGLE_MAPS_API_KEY__ = ${JSON.stringify(mapsApiKey)};`);
          }
          lines.push(`window.__NEARO_API_BASE_URL__ = ${JSON.stringify(apiBaseUrl)};`);
          lines.push(`window.__NEARO_ADMIN_URL__ = ${JSON.stringify(adminUrl)};`);
          const scriptTag = `<script>${lines.join(' ')}</script>`;
          return html.replace('</head>', `  ${scriptTag}\n  </head>`);
        },
      },
      // Copies static plain-JS/CSS files and unbundled src assets into dist/
      {
        name: 'copy-unbundled-static-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) return;

          for (const filename of ['script.js', 'style.css']) {
            const srcFile = path.resolve(__dirname, filename);
            const destFile = path.resolve(distDir, filename);
            if (fs.existsSync(srcFile)) {
              fs.copyFileSync(srcFile, destFile);
            }
          }

          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 5174,
      proxy: {
        '/api': {target: proxyTarget, changeOrigin: true},
        '/socket.io': {target: proxyTarget, changeOrigin: true, ws: true},
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
