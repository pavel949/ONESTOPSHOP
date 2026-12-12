// Run from the repository root after installing dependencies. No emitted JS or calls to the app.
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const git = (...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const files = git('ls-files','src','server','server.ts').split('\n')
  .filter(f=>/\.tsx?$/.test(f)&&!f.endsWith('.d.ts'));
const report = {tree:git('rev-parse','HEAD:src'), serverTree:git('rev-parse','HEAD:server'), serverEntry:git('rev-parse','HEAD:server.ts'), files:files.length};
const seen=new Set();
for(const entry of ['src/main.tsx','server.ts']){
  const {metafile:{inputs}}=await build({entryPoints:[entry],packages:'external',platform:entry==='server.ts'?'node':'browser',format:'esm',
    write:false,metafile:true,bundle:true,outdir:'dist',loader:{'.webp':'file','.jpg':'file','.png':'file','.svg':'file'}});
  const edges=Object.fromEntries(Object.keys(inputs).filter(f=>files.includes(f)).map(f=>[f,inputs[f].imports.filter(i=>!i.external&&files.includes(i.path)).map(i=>({to:i.path,kind:i.kind}))]));
  const visited=new Set(),stack=[],cycles=[];
  function visit(f){
    const index=stack.indexOf(f);
    if(index>=0){cycles.push([...stack.slice(index),f]);return;}
    if(visited.has(f))return;
    visited.add(f);seen.add(f);stack.push(f);
    for(const {to} of edges[f])visit(to);
    stack.pop();
  }
  visit(entry);
  report[entry]={count:visited.size,cycles,edges};
  console.log(entry,visited.size,cycles.length,cycles.slice(0,2));
}
report.outside=files.filter(f=>!seen.has(f));
console.log(files.length,report.outside);
writeFileSync(new URL('evidence/main-modules.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
