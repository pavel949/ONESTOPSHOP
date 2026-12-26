process.env.NODE_ENV = 'production';
import { build as client } from 'vite';
import { build as server } from 'esbuild';
import { readFileSync, rmSync } from 'node:fs';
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
// AI Studio caps the published app at 250 MB; assume node_modules counts. Only packages listed under
// "dependencies" are installed beside the server; anything else it imports (React, Firebase web SDK)
// is bundled into server.cjs. Vite is loaded by the development server only.
const runtime = Object.keys(JSON.parse(readFileSync('package.json','utf8')).dependencies);
const external = [...runtime,'vite'].flatMap(name=>[name,name+'/*']);
await server({entryPoints:['server.ts'],bundle:true,platform:'node',format:'cjs',external,
  sourcemap:false,outfile:'dist/server.cjs',define:{'import.meta.env':'{}',__OSS_SOURCE__:JSON.stringify(id),__MEDIA_ORIGIN__:JSON.stringify(media??'')}});
await server({entryPoints:['server/lifestyleEventJob.ts'],bundle:true,platform:'node',format:'cjs',external,
  sourcemap:false,outfile:'dist/event-jobs.cjs',define:{'import.meta.env':'{}',__OSS_SOURCE__:JSON.stringify(id),__MEDIA_ORIGIN__:JSON.stringify(media??'')}});
if (id !== sourceId()) throw Error('Source changed during build');
console.log('OneStopShop source',id);
console.log('Media', media ? 'from '+media : 'served locally');
