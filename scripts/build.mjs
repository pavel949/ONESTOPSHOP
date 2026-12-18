process.env.NODE_ENV = 'production';
import { build as client } from 'vite';
import { build as server } from 'esbuild';
import { sourceId } from './release.mjs';

const id = sourceId();
await client({mode:'production',plugins:[{
  name:'release-marker',
  transformIndexHtml(html) {
    return html.replace('</head>', '<meta name="oss-release" content="'+id+'"></head>');
  },
}]});
await server({entryPoints:['server.ts'],bundle:true,platform:'node',format:'cjs',packages:'external',
  sourcemap:true,outfile:'dist/server.cjs',define:{'import.meta.env':'{}',__OSS_SOURCE__:JSON.stringify(id)}});
if (id !== sourceId()) throw Error('Source changed during build');
console.log('OneStopShop source',id);
