import {nextRequest} from './layantaraGuard'
import {scopeOf,operations} from './stockOps'
import {resort,visibleStock,canEdit} from '../src/domain/stockAccess'
import {stockWeek} from './stockWeek'
import {localRules,saveStock,projectStock} from './managedStock'
import {nearestStay} from './resortAlternatives'
import {layantaraMarkup,loadLayantaraTerms} from './layantaraTerms'
import {parseCapacity,partyFit,allocationFit,allocationFor} from '../src/domain/resortCapacity'
import {intake,ownerUid,drainInbox} from "./resortInbox";
import {resortStep} from "./resortFlow";
import {guestIdentity,guestAllowed,guestIntro} from './guestRequest';
import type { Express } from "express";
import { createHash } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { ledgerDb, requireUser, isLedgerAdmin } from "./ledger";
import { createRateLimiter, clientIp } from "./security";
import {
  availability,
  calendar,
  settlement,
  matchesSelection,
  parseRates,
  serial,
  today,
  type Inventory,
} from "./layantaraModel";
import {
  readSource,
  enabled,
  syncGuests,
  loadPartnerRates,
} from "./layantaraSync";
import {
  ADMIN_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
} from "../src/utils/contactRouting";

let tariff: { at: number; rows: ReturnType<typeof parseRates> } | undefined;
async function getRates(db: Firestore, force: boolean) {
  if (!force && tariff && Date.now() - tariff.at < 60000) return tariff.rows;
  try {
    const rows = await loadPartnerRates((await loadLayantaraTerms(db))?.ratePeriods);
    tariff = { at: Date.now(), rows };
    return rows;
  } catch {
    tariff = undefined;
    return [];
  }
}
let cached: { at: number; data: Inventory } | undefined;
let loading: Promise<Inventory> | undefined;
async function refresh() {
  const { inventory } = await readSource();
  cached = { data: inventory, at: Date.now() };
  return inventory;
}
async function browse() {
  if (cached && Date.now() - cached.at < 60000) return cached.data;
  return (loading ??= refresh().finally(() => {
    loading = undefined;
  }));
}
export function registerLayantara(app: Express) {
  const limiter = createRateLimiter({
    windowMs: 60000,
    max: () => 30,
    key: clientIp,
  });
  app.post("/api/layantara/:action", limiter, async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const db = ledgerDb();
    if (!db) return res.sendStatus(503);
    const action = req.params.action;
    const input = req.body ?? {};
    try {
      if(action==="flow"){
       const actor=await requireUser(req)
       if(!actor)return res.sendStatus(401)
       try{return res.json(await resortStep(db,actor.uid,await isLedgerAdmin(actor),input))}
       catch(e){return e instanceof Error&&e.message==="quote_changed"?res.status(409).json({error:"quote_changed"}):res.sendStatus(409)}
      }
      const rates = db.doc("layantaraConfig/rates");
      if(action==="apartments"){
        const snapshot=await rates.get()
        return res.json({stock:projectStock(snapshot.get("managed"))})
      }
      if(action==='operations'){
        const actor=await requireUser(req)
        if(!actor)return res.sendStatus(401)
        const result=await operations(db,actor,input)
        return result?res.json(result):res.sendStatus(403)
      }
      if(action==='stock-week'||action==='stock-guest'){
        const actor=await requireUser(req)
        if(!actor)return res.sendStatus(401)
        const scope=await scopeOf(db,actor)
        if(!scope.projects.includes(resort))return res.sendStatus(403)
        if(action==='stock-week'){
          const week=await stockWeek(db,await browse(),input.start)
          if(!scope.rights.includes('finance'))week.stays=week.stays.map(({id,arrival,departure,status,units})=>({id,arrival,departure,status,units,gross:undefined,bookingId:undefined,commission:undefined,cost:undefined}))
          return res.json(week)
        }
        if(!scope.rights.includes('guest'))return res.sendStatus(403)
        if(typeof input.id!=='string'||!/^RES-\d+$/.test(input.id))return res.sendStatus(400)
        const record=(await browse()).bookings.find(b=>b.id===input.id&&b.status!=='Cancelled')
        const stay=await db.collection('layantaraStays').doc(input.id).get()
        if(!record||!stay.exists||stay.get('arrival')!==record.arrival||stay.get('departure')!==record.departure||stay.get('status')==='Cancelled'||JSON.stringify(stay.get('units'))!==JSON.stringify(record.units))return res.sendStatus(409)
        return res.json(Object.fromEntries(['name','adults','children','channel',...(scope.rights.includes('finance')?['paymentStatus']:[]),'breakfast','included'].map(k=>[k,stay.get(k)])))
      }
      if(action==="stock"||action==="stock-save"){
        const actor=await requireUser(req)
        if(!actor)return res.sendStatus(401)
        const scope=await scopeOf(db,actor)
        if(!scope.projects.length)return res.sendStatus(403)
        if(action==="stock-save"){
          const status=await saveStock(db,actor.uid,async tx=>canEdit(await scopeOf(db,actor,tx),input.change),input.revision,input.change)
          if(status!==200)return res.sendStatus(status)
        }
        const snapshot=await rates.get()
        return res.json({scope,stock:visibleStock(snapshot.get("managed")??{},scope),revision:snapshot.get("revision")??0})
      }
      if (["manage", "save", "sync","capacity"].includes(action)) {
        const actor = await requireUser(req);
        if (!actor || !(await isLedgerAdmin(actor))) return res.sendStatus(403);
        if (action === "sync") return res.json(await syncGuests(db));
        if(action==="capacity"){
          try{parseCapacity(input.csv)}catch{return res.sendStatus(400)}
          const ok=await db.runTransaction(async tx=>{
            const record=await tx.get(rates)
            if((record.get("revision")??0)!==input.revision)return false
            const update={capacityCsv:input.csv,actor:actor.uid,updated:FieldValue.serverTimestamp(),revision:input.revision+1}
            tx.set(rates,update,{merge:true})
            tx.create(rates.collection("capacityHistory").doc(String(update.revision)),update)
            return true
          })
          return ok?res.json({ok:true}):res.sendStatus(409)
        }
        if (action === "save") {
          let rows;
          try {
            rows = parseRates(input.csv);
          } catch {
            return res.sendStatus(400);
          }
          const ok = await db.runTransaction(async (tx) => {
            const record = await tx.get(rates);
            if ((record.get("revision") ?? 0) !== input.revision) return false;
            tx.set(rates, {
              csv: input.csv,
              revision: input.revision + 1,
              updated: FieldValue.serverTimestamp(),
              actor: actor.uid,
            },{merge:true});
            return true;
          });
          return ok ? res.json({ count: rows.length }) : res.sendStatus(409);
        }
        const [rate, sync, stays] = await Promise.all([
          rates.get(),
          db.doc("layantaraConfig/sync").get(),
          db
            .collection("layantaraStays")
            .orderBy("arrival", "desc")
            .limit(2000)
            .get(),
        ]);
        return res.json({
          enabled: enabled(),
          capacityCsv:rate.get("capacityCsv")??"",
          csv: rate.get("csv") ?? "",
          revision: rate.get("revision") ?? 0,
          lastSync: sync.get("at") ?? null,
          missing: sync.get("missing") ?? 0,
          stays: stays.docs.map((d) => {
            const { digest, updated, ...r } = d.data();
            return r;
          }),
        });
      }
      if (enabled() && action === "calendar") {
        const [inv, config, base] = await Promise.all([
          browse(),
          rates.get(),
          getRates(db, false),
        ]);
        const csv = config.get("csv");
        const local=localRules(inv,[...(csv ? parseRates(csv) : []), ...base],config.get("managed"))
        return res.json(calendar(local.inventory,local.rates,today(),await layantaraMarkup(db)));
      }
      if (!enabled() || !["search", "request"].includes(action))
        return res.sendStatus(503);
      const { from, until, selected, adults, children } = input;
      if (
        typeof from !== "string" ||
        typeof until !== "string" ||
        from < today()
      )
        return res.sendStatus(400);
      try {
        if (serial(until) <= serial(from)) return res.sendStatus(400);
      } catch {
        return res.sendStatus(400);
      }
      // A visitor may ask without an account: a name and a phone are enough to answer.
      const member = action === "request" ? await requireUser(req) : null;
      const guest = action === "request" && !member ? guestIdentity(input.guest) : null;
      if (action === "request" && !member && !guest) return res.sendStatus(401);
      if (guest && !guestAllowed(clientIp(req), guest.uid)) return res.sendStatus(429);
      const user = member ?? guest;
      const [base, sourceInventory, config] = await Promise.all([
        getRates(db, !!user),
        user ? refresh() : browse(),
        rates.get(),
      ]);
      const csv = config.get("csv");
      const {inventory:inv,rates:schedule}=localRules(sourceInventory,[...(csv ? parseRates(csv) : []), ...base],config.get("managed"))
      if (serial(from) < inv.start || serial(until) > inv.end)
        return res.sendStatus(422);
      const markup = await layantaraMarkup(db);
      const result = availability(inv, schedule, from, until, markup);
      const policy=parseCapacity(config.get("capacityCsv")??"")
      if (!user) {
        if(adults===undefined&&children===undefined)return res.json(result)
        if(!Number.isInteger(adults)||adults<1||!Number.isInteger(children)||children<0||adults+children>500)return res.sendStatus(400)
        const alternative=input.nearby===true?nearestStay(inv,schedule,policy,from,until,adults,children,input.bedrooms,today(),result,markup):null
        return res.json({...result,alternative,options:result.options.map(o=>({...o,fit:partyFit(policy,[o.code],from,until,adults,children)}))})
      }
      if (
        !Array.isArray(selected) ||
        !selected.length ||
        selected.length > 39 ||
        new Set(selected.map((s) => s?.code)).size !== selected.length ||
        !Number.isInteger(adults) ||
        adults < 1 ||
        !Number.isInteger(children) ||
        children < 0 ||
        adults + children > 500
      )
        return res.sendStatus(400);
      if (!matchesSelection(selected, result.options))
        return res.sendStatus(409);
      const options = result.options.filter((o) =>
        selected.some((s) => s?.code === o.code && s.total === o.total),
      );

      const codes=options.map(o=>o.code)
      const allocation=codes.length>1?allocationFor(codes,input.allocation,adults,children):null
      if(codes.length>1&&!allocation)return res.sendStatus(400)
      const fit=allocationFit(policy,codes,from,until,adults,children,allocation)
      if(fit==='exceeds'||selected.some(s=>s.fit==='fits')&&fit==='review'&&options.length===1)return res.sendStatus(409)
      const units = options.map((o) => o.code).join(", ");
      const total = options.some((o) => o.total === null)
        ? null
        : options.reduce((n, o) => n + o.total!, 0);
      const rootId =
        "enq_" +
        createHash("sha256")
          .update(
            JSON.stringify([
              "layantara",
              user.uid,
              from,
              until,
              options,
              ...(allocation?[allocation]:[]),
              adults,
              children,
            ]),
          )
          .digest("hex")
          .slice(0, 40);
      const rootQuote = db.collection("layantaraQuotes").doc(rootId);
      const profile = guest ? null : await db.collection("users").doc(user.uid).get();
      const clientName = String(
        guest?.name || profile?.get("name") || member?.email || "Guest",
      ).slice(0, 120);
      const message = (guest ? guestIntro(guest) + "\n" : "") + [
        "Layantara Villa Resort",
        units,
        from + " – " + until,
        adults + " adults",
        children + " children",
        ...(allocation?allocation.map(r=>r.code+" · "+r.adults+" adults + "+r.children+" children"):[]),
        total === null ? "Quote requested" : (total / 100).toFixed(2) + " THB",
        "Subject to occupancy and resort confirmation",
      ].join(" · ");
      const owner=await ownerUid();
      const now = FieldValue.serverTimestamp();
      const ok = await db.runTransaction(async (tx) => {
        const [root, latest] = await tx.getAll(rootQuote, rates);
        if (latest.get("revision") !== config.get("revision")) return false;
        const currentId=root.get("latestRequestId")??rootId
        if(typeof currentId!=="string"||!/^enq_[a-f0-9]{40}$/.test(currentId))return false
        const current=currentId===rootId?root:await tx.get(db.doc("layantaraQuotes/"+currentId))
        const prior=await tx.get(db.doc("enquiries/"+currentId))
        if(current.exists!==prior.exists || (root.exists&&!current.exists))return false
        let id=rootId
        if(prior.exists){
          if(prior.get("userId")!==user.uid||prior.get("propertyId")!=="layantara-villa-resort")return false
          const decision=nextRequest(currentId,current.get("state"),prior.get("status")==="closed",input.repeatOf)
          if(decision.kind!=="create")return decision
          id=decision.id
        }
        const record=db.doc("enquiries/"+id)
        {
          const quote = settlement(
            schedule,
            options.map((o) => o.code),
            from,
            until,
            markup,
          );
          if ((quote?.grossSatang ?? null) !== total) return false;
          const enquiry={
            id,
            userId: user.uid,
            destinationId: "phuket",
            propertyId: "layantara-villa-resort",
            ...(owner ? {targetOwnerId:owner}:{}),
            enquiryType: "booking_inquiry",
            subjectTitle: "Layantara Villa Resort · " + units,
            unitName: units,
            checkInDate: from,
            checkOutDate: until,
            guests: adults + children,
            clientEmail: member?.email ?? "",
            clientName,
            clientPhone: guest?.phone ?? String(profile?.get("phone") ?? "").slice(0, 60),
            message,
            messages: [
              {
                senderRole: "client",
                senderName: clientName,
                text: message,
                sentAtText: today(),
              },
            ],
            recipientEmail: ADMIN_CONTACT_EMAIL,
            recipientWhatsApp: ADMIN_WHATSAPP_DISPLAY,
            status: "new",
            createdAtText: today(),
            createdAt: now,
            updatedAt: now,
          };
          await intake(db,tx,id,enquiry,owner,total??0)
          tx.create(record,enquiry)
          tx.create(db.collection("layantaraQuotes").doc(id), {
            quote,adults,children,allocation,rev:0,capacityStatus:fit,capacityRevision:config.get("revision")??0,
            from,
            until,
            units,
            createdAt: now,
            state: "requested",
          });

        }
        if(id!==rootId)tx.update(rootQuote,{latestRequestId:id})
        return {kind:"created",id} as const;
      });
      if(!ok)return res.sendStatus(409)
      if(ok.kind==="closed")return res.status(410).json({closedId:ok.id})
      await drainInbox(db,ok.id).catch(()=>{});
      return res.json({id:ok.id,existing:ok.kind==="existing"});
    } catch {
      return res.sendStatus(503);
    }
  });
  if (enabled() && process.env.LAYANTARA_CRM_SYNC === "true") {
    const tick = () => {
      const db = ledgerDb();
      if (db)
        void syncGuests(db).catch(() =>
          console.warn("Layantara sync needs review"),
        );
    };
    tick();
    setInterval(tick, 15 * 60000).unref();
  }
}
