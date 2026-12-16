// Isolated PostgreSQL staging adapter. Not a production migration or route.
import {readNativeMyunoRevision} from './catalogue-native-myuno.mjs';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
const keyOk=v=>typeof v==='string'&&/^ch_[a-f0-9]{64}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ver=v=>Number.isSafeInteger(v)&&v>0;
const errors=new Set(['source_unavailable','invalid_snapshot','stale','conflict','readback_mismatch','forbidden','unavailable','journal_unavailable']);
export function createPostgresTestCatalogueStore(sql,{channel}){
 if(process.env.CATALOGUE_HUB_TEST_ONLY!=='1'||channel!=='myuno'||typeof sql?.begin!=='function')throw Error('isolated PostgreSQL only');
 async function boundary(tx){
  const [b]=await tx`select current_database() as db, current_user as actor`;
  if(b?.db!=='catalogue_hub_test'||b.actor!=='catalogue_hub_worker')throw Error('isolated role/database only');
 }
 return {
  async transact(scope,fn){
   const role=scope.role??'intake';
   if(!keyOk(scope.key)||!id(scope.actorId)||!id(scope.supplierId)||!['intake','review'].includes(role))throw Error('scope');
   return sql.begin('isolation level serializable',async tx=>{
    await boundary(tx);
    // Revocation writers must acquire this same actor lock; isolated fixture tests
    // exercise sequential revocation. Production revocation protocol is not wired.
    await tx`select pg_advisory_xact_lock(hashtextextended(${'catalogue-hub-actor:'+scope.actorId},0))`;
    const [acl]=await tx`select active, roles, channels, suppliers from catalogue_hub_private.principals where actor_id=${scope.actorId}`;
    if(acl?.active!==true||!acl.roles.includes(role)||!acl.channels.includes(channel)||!acl.suppliers.includes(scope.supplierId))return fn({authorized:false});
    await tx`select pg_advisory_xact_lock(hashtextextended(${scope.key},0))`;
    const [row]=await tx`select record from catalogue_hub_private.drafts where key=${scope.key}`;
    const current=row?.record??null;
    if(current&&(current.key!==scope.key||current.supplierId!==scope.supplierId||current.channel!==channel))throw Error('scope mismatch');
    let wrote=false,audited=false;
    return fn({authorized:true,current,
     async verifyNativeRevision(record){if(role!=='review'||record!==current)return false;return readNativeMyunoRevision(tx,record)},
     async save(record){
      if(role!=='intake'||wrote||record.key!==scope.key||record.supplierId!==scope.supplierId||record.channel!==channel||!ver(record.version)||!sha(record.digest)||record.visibility!=='private'||record.active!==false||record.verified!==false||record.publicationAllowed!==false||(current&&record.version<=current.version))throw Error('invalid revision');
      wrote=true;
      await tx`insert into catalogue_hub_private.revisions(key,version,record) values(${scope.key},${record.version},${tx.json(record)})`;
      await tx`insert into catalogue_hub_private.drafts(key,record) values(${scope.key},${tx.json(record)}) on conflict(key) do update set record=excluded.record`;
     },
     async audit(e){
      if(role!=='intake'||!wrote||audited||e.key!==scope.key||!ver(e.version)||!sha(e.digest)||!['create','revision'].includes(e.action))throw Error('audit');
      audited=true;await tx`insert into catalogue_hub_private.audit(key,version,digest,action) values(${scope.key},${e.version},${e.digest},${e.action})`;
     },
     async readDecision(v){if(role!=='review'||!ver(v))throw Error('review');const [r]=await tx`select record from catalogue_hub_private.decisions where key=${scope.key} and version=${v}`;return r?.record??null},
     async saveDecision(d){
      if(role!=='review'||!current||d.key!==scope.key||d.channel!==channel||d.version!==current.version||d.digest!==current.digest||d.actorId!==scope.actorId||!['approve','reject'].includes(d.decision)||d.publicationAllowed!==false)throw Error('decision');
      await tx`insert into catalogue_hub_private.decisions(key,version,record) values(${scope.key},${d.version},${tx.json(d)})`;
     }
    });
   });
  },
  async reportError({channel:ch,key,code}){
   if(ch!==channel||key!==null&&!keyOk(key)||!errors.has(code))throw Error('invalid error');
   await sql.begin(async tx=>{await boundary(tx);await tx`insert into catalogue_hub_private.failures(channel,key,code) values(${channel},${key},${code})`});
  }
 };
}
