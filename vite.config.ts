import {localizedJsx} from './scripts/localizeJsx';
import {siteTexts} from './scripts/siteTexts';
import {mediaOriginPlugin} from './scripts/mediaOrigin';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const disableHmr = process.env.DISABLE_HMR === 'true';
  return {
    plugins: [mediaOriginPlugin(), localizedJsx(), siteTexts(), react(), tailwindcss(), {
      name: 'disable-studio-ws',
      apply: 'serve',
      transform(code, id) {
        if (!disableHmr) return null;
        if (!id.endsWith('/vite/dist/client/client.mjs') && id !== '/@vite/client') return null;
        return code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket disabled in studio preview */',
        );
      },
    }, {
      name: 'precompress-static',
      apply: 'build',
      writeBundle(options, bundle) {
        if (!options.dir) return;
        for (const [name, asset] of Object.entries(bundle)) {
          if (!/^assets\/[^/]+\.(js|css)$/.test(name)) continue;
          const content = asset.type === 'chunk' ? asset.code : asset.source;
          writeFileSync(path.join(options.dir, name + '.gz'), gzipSync(content, { level: 9 }));
          // Quality 6 is ~40x faster than 11 (cuts ~14s from build time) while keeping strong compression.
          writeFileSync(path.join(options.dir, name + '.br'), brotliCompressSync(content, {
            params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 6, [zlibConstants.BROTLI_PARAM_SIZE_HINT]: Buffer.byteLength(content) },
          }));
        }
      },
    }],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      include: [
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        '@firebase/util',
        '@vis.gl/react-google-maps',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'firebase/storage',
        'lucide-react',
        'motion/react',
        'read-excel-file/universal-single-thread',
        'web-vitals',
      ],
    },
    build: {
      rollupOptions: {
        output: {
          // Vendor code changes rarely, so it is cached across deploys instead of re-downloaded with the app.
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            // Firebase loads after first paint (src/firebaseLazy.ts). The first-paint graph uses only
            // Sha1 from @firebase/util, so util gets its own small chunk instead of pulling in the SDK.
            if (/\/node_modules\/@firebase\/util\//.test(id)) return 'vendor-firebase-util';
            // The thin firebase/<product> entry files belong with their product, or chunks import each other.
            if (/\/(@firebase|firebase)\/(firestore|webchannel-wrapper)\/|\/re2js\//.test(id)) return 'vendor-firestore';
            if (/\/(@firebase|firebase)\/auth\//.test(id)) return 'vendor-auth';
            if (/\/(@firebase|firebase)\/storage\//.test(id)) return 'vendor-storage';
            if (/\/(@firebase\/(app|component|logger)|firebase|idb)\//.test(id)) return 'vendor-firebase';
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
      hmr: !disableHmr,
      ws: disableHmr ? false : undefined,
      watch: disableHmr ? { usePolling: false } : {},
    },
  };
});
