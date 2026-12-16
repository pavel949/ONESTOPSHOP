import {readFileSync} from 'node:fs'
const doc=readFileSync(new URL('../docs/launch-plan.md',import.meta.url),'utf8')
const ids=new Set()
for(const [prefix,n] of Object.entries({U:21,S:17,O:11,R:8,D:8}))
 for(let i=1;i<=n;i++)ids.add(prefix+String(i).padStart(2,'0'))
const rows=doc.split('\n').filter(s=>/^\| [A-Z]\d/.test(s)).map(s=>s.split('|').slice(1,-1).map(t=>t.trim()))
const log=doc.split('## Журнал и контроль')[1].split('\n').filter(s=>/^\| \d{4}-\d\d-\d\d /.test(s)).map(s=>s.split('|').slice(1,-1).map(t=>t.trim()))
for(const r of rows){
 const [id,phase,priority,owner,status,test,proof]=r
 if(!ids.delete(id)||r.length!==7||!['А','Б','В','Г','Д'].includes(phase)||!/^P[012]$/.test(priority)||!owner||!test||!proof||!['Проверить','Частично','В работе','Блок','Принято','Позже'].includes(status))throw Error('Invalid row '+id)
 if(status==='Принято'&&!log.some(l=>l[1]===id&&l.length===7&&l.slice(2,6).every(x=>x&&x!=='—')&&/https?:\/\/|\b[a-f0-9]{7,40}\b/.test(l[5])))throw Error('Missing acceptance evidence '+id)
}
if(ids.size)throw Error('Missing '+[...ids])
console.log('Total',rows.length)
for(const priority of ['P0','P1','P2']){
 const group=rows.filter(r=>r[2]===priority)
 console.log(priority,group.length,'accepted',group.filter(r=>r[4]==='Принято').length,'partial',group.filter(r=>r[4]==='Частично').length)
}
for(const phase of 'АБВГД')console.log(phase,'open',rows.filter(r=>r[1]===phase&&r[4]!=='Принято').map(r=>r[0]).join(' '))
