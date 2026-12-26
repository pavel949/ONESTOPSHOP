import type {Express} from 'express';
import {randomUUID} from 'node:crypto';
import {ledgerDb,requireUser,isLedgerAdmin} from './ledger';
import {emailReady,sendDeskEmail} from './leadDesk';
import {clientIp,createRateLimiter} from './security';
import {isSupplyLane,supplyTrack,supplyPrefix} from '../src/domain/supplyIntent';
import {supplierHref} from '../src/domain/invite';
import {regions} from '../src/domain/marketHubs';

export function validInvite(v:any){
  return v && typeof v.email==='string' && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v.email) &&
    v.email.length<=254 && regions.includes(v.dest) && isSupplyLane(v.lane) && ['ru','en','de','fr','th','zh'].includes(v.lang);
}
export function canAdvance(i:any,action:string,now:number){
  return !!i && !i.revoked && i.expires>now && !i.submitted &&
    (action==='opened'||action==='started'||action==='submitted'||(action==='send'&&!i.sent&&!i.sending));
}
// An invitation only measures progress. It never grants account access or publishes a listing.
export function registerPartnerInvites(app:Express){
  const base='/api/partner-invites';
  app.use(base,createRateLimiter({windowMs:60000,max:()=>60,key:clientIp}));
  app.post(base,async(req,res)=>{
    res.set('Cache-Control','no-store');
    try{
      const {action,id,dest}=req.body||{};
      const db=ledgerDb();
      if(!db)return res.sendStatus(503);
      const rows=db.collection('partnerInvitations');
      const progress=['opened','started','submitted'].includes(action);
      const user=action==='opened'?null:await requireUser(req);
      if(action!=='opened'&&!user)return res.sendStatus(401);
      if(!progress&&!await isLedgerAdmin(user!))return res.sendStatus(403);
      if(action==='list'&&regions.includes(dest)){
        const query=rows.where('dest','==',dest).orderBy('__name__');
        const cursor=req.body.cursor;
        if(cursor&&(typeof cursor!=='string'||!/^[-a-f0-9]{36}$/.test(cursor)))return res.sendStatus(400);
        const docs=await (cursor?query.startAfter(cursor):query).limit(500).get();
        return res.json({ready:emailReady()&&!process.env.FIRESTORE_EMULATOR_HOST,cursor:docs.size===500?docs.docs[499].id:null,items:docs.docs.map(d=>({id:d.id,...d.data()})).sort((a:any,b:any)=>b.created-a.created)});
      }
      if(action==='create'&&validInvite(req.body)){
        const ref=rows.doc(randomUUID()),now=Date.now();
        const {lane,email,lang}=req.body;
        await ref.create({dest,lane,email:email.toLowerCase(),lang,created:now,expires:now+14*86400000,createdBy:user!.uid});
        return res.json({id:ref.id});
      }
      if(typeof id!=='string'||!/^[-a-f0-9]{36}$/.test(id))return res.sendStatus(400);
      const ref=rows.doc(id);
      if(action==='revoke'){await ref.update({revoked:Date.now()});return res.json({ok:true})}
      if(action==='send'&&(!emailReady()||process.env.FIRESTORE_EMULATOR_HOST))return res.sendStatus(503);
      const result=await db.runTransaction(async tx=>{
        const data=(await tx.get(ref)).data(),now=Date.now();
        if(!data||!canAdvance(data,action,now))return null;
        if(progress){
          if(data.dest!==dest||data.lane!==req.body.lane)return null;
          if(action!=='opened'&&user?.email?.toLowerCase()!==data.email)return null;
          if(action==='submitted'){
            const partnerId=req.body.partnerId;
            if(typeof partnerId!=='string'||!/^prt_[a-f0-9]{64}$/.test(partnerId))return null;
            const account=await tx.get(db.collection('partnerAccounts').doc(partnerId));
            const lane=data.lane as keyof typeof supplyTrack;
            if(!account.exists||account.get('userId')!==user!.uid||account.get('destinationId')!==dest||
              account.get('track')!==(lane==='managed'?'property_owner':supplyTrack[lane])||
              !String(account.get('portfolioSummary')||'').startsWith(lane==='managed'?'[management_company]':supplyPrefix(lane)))return null;
            // A completed authenticated submission can arrive before the earlier telemetry requests.
            tx.update(ref,{opened:data.opened||data.started||now,started:data.started||now,submitted:now,partnerId});
          }else if(!data[action])tx.update(ref,action==='started'?{opened:data.opened||now,started:now}:{opened:now});
        }else tx.update(ref,{sending:now});
        return data;
      });
      if(progress)return res.json({ok:true});
      if(!result)return res.sendStatus(409);
      const link='https://myunoglobal.com'+supplierHref(result.dest,result.lang,result.lane)+'&invitation='+id;
      const ru=result.lang==='ru';
      const accepted=await sendDeskEmail([result.email],ru?'myUNO · Приглашение партнёра':'myUNO · Partner invitation',
        (ru?'Заполните анкету партнёра myUNO. Для привязки заявки войдите с этим адресом электронной почты. ':'Complete your myUNO partner application. Sign in with this email address to link the application. ')+link);
      await ref.update({sending:null,...accepted?{sent:Date.now()}:{unconfirmed:Date.now()}});
      return accepted?res.json({ok:true}):res.sendStatus(502);
    }catch{return res.sendStatus(500)}
  });
}
