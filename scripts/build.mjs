process.env.NODE_ENV = 'production';
import { build as client } from 'vite';
import { build as server } from 'esbuild';
import { rmSync } from 'node:fs';
import { sourceId } from './release.mjs';
import { mediaOrigin, MEDIA_PREFIXES } from './mediaOrigin.ts';

const media = mediaOrigin();

const id = sourceId();
await client({mode:'production',plugins:[{
  name:'release-marker',
  transformIndexHtml(html) {
    return html.replace('</head>', '<meta name="oss-release" content="'+id+'"></head>');
  },
}]});
// Media served from the origin is not shipped inside the container image.
if (media) for (const prefix of MEDIA_PREFIXES) rmSync('dist/'+prefix, {recursive:true, force:true});
await server({entryPoints:['server.ts'],bundle:true,platform:'node',format:'cjs',packages:'external',
  sourcemap:true,outfile:'dist/server.cjs',define:{'import.meta.env':'{}',__OSS_SOURCE__:JSON.stringify(id),__MEDIA_ORIGIN__:JSON.stringify(media??'')}});
if (id !== sourceId()) throw Error('Source changed during build');
console.log('OneStopShop source',id);
console.log('Media', media ? 'from '+media : 'served locally');
