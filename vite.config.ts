import {localizedJsx} from './scripts/localizeJsx';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const manualRefresh = process.env.DISABLE_HMR === 'true' || process.env.AI_STUDIO_PREVIEW === 'true';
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
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'lucide-react',
        'motion/react',
      ],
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
      // Studio disables live updates during edits. Native file events must still
      // invalidate Vite's transformed modules for the next explicit refresh.
      hmr: !manualRefresh,
      ...(manualRefresh ? {ws: false as const, watch: {usePolling: false}} : {}),
    },
  };
});
