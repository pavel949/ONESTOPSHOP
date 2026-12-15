import {localizedJsx} from './scripts/localizeJsx';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [localizedJsx(), react(), tailwindcss(), {
      name: 'precompress-static',
      apply: 'build',
      writeBundle(options, bundle) {
        if (!options.dir) return;
        for (const [name, asset] of Object.entries(bundle)) {
          if (!/^assets\/[^/]+\.(js|css)$/.test(name)) continue;
          const content = asset.type === 'chunk' ? asset.code : asset.source;
          writeFileSync(path.join(options.dir, name + '.gz'), gzipSync(content, { level: 9 }));
          writeFileSync(path.join(options.dir, name + '.br'), brotliCompressSync(content, {
            params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11, [zlibConstants.BROTLI_PARAM_SIZE_HINT]: Buffer.byteLength(content) },
          }));
        }
      },
    }],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          // Vendor code changes rarely, so it is cached across deploys instead of re-downloaded with the app.
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'vendor-firebase';
            if (id.includes('/motion/') || id.includes('/framer-motion/') || id.includes('/motion-dom/')) return 'vendor-motion';
            if (id.includes('/lucide-react/')) return 'vendor-icons';
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) return 'vendor-react';
            return undefined;
          },
        },
      },
    },
    server: {
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
