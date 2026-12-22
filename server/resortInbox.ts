import { commercial } from './salesDesk';
import {deliveryReceipt,retryWindow} from './resortDeliveryReceipt';
import { getAuth } from "firebase-admin/auth";
import {
  FieldValue,
  type Firestore,
  type Transaction,
  type DocumentData,
} from "firebase-admin/firestore";
import { initial, draft, campaign } from "../src/domain/crm";
import { createHash, randomUUID } from "node:crypto";
import { getApps } from "firebase-admin/app";
import { openLead, deskSettings, telegramNotice } from "./leadDesk";
export const recipient = "pavel@ignatevestate.com";
const now = () => FieldValue.serverTimestamp();
const clean = (x: unknown, n: number) =>
  String(x ?? "")
    .trim()
    .slice(0, n);
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
export async function ownerUid() {
  try {
    const app = getApps().find((a) => a.name === "ledger");
    if (!app) return "";
    const owner = await getAuth(app).getUserByEmail(recipient);
    return owner.emailVerified && !owner.disabled ? owner.uid : "";
  } catch {
    return "";
  }
}
export async function propertyOperator(db: Firestore, guest?: string, lookup = ownerUid) {
  const uid = await lookup();
  if (!uid || uid === guest || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return;
  if ((await db.doc('admins/' + uid).get()).get('active') === false) return;
  return uid;
}
export function alertOwner(
  db: Firestore,
  tx: Transaction,
  id: string,
  uid: string,
  evt: string,
) {
  const key = "stay_" + hash(id + ":" + evt);
  if (uid)
    tx.create(db.doc("users/" + uid + "/notifications/" + key), {
      id: key,
      read: false,
      createdAt: now(),
      kind: "enquiry_new",
      referenceId: id,
      titleRu: evt==="new"?"Новая заявка":"Обновление заявки",
      titleEn: evt==="new"?"New enquiry":"Enquiry updated",
      bodyRu: "Открыть CRM",
      bodyEn: "Open CRM",
    });
  tx.create(db.doc("resortOutbox/" + key), {
    id,
    isNew: evt==="new",
    createdAt: now(),
    next: Date.now(),
    bell: !!uid,
    email: false,
    telegram: false,
    state: "pending",
    attempt: 0,
  });
}
// Called after all other transaction reads. One enquiry, one deal, one account contact.
export async function intake(
  db: Firestore,
  tx: Transaction,
  id: string,
  row: DocumentData,
  uid: string,
  amount = 0,
) {
  const crm = db.doc("crmClients/u_" + row.userId),
    deal = db.doc("crmOpportunities/" + id),
    marker = db.doc("resortIntake/" + id);
  const [done, person, prior, pipe] = await tx.getAll(
    marker,
    crm,
    deal,
    db.doc("crmPipelines/" + row.destinationId),
  );
  if (done.exists) return;
  // uid comes from the server's verified owner lookup, never a submitted
  // targetOwnerId. Explicitly disabled admins may not receive new cases.
  const owner = /^[a-zA-Z0-9_-]{1,128}$/.test(uid) && uid !== row.userId &&
    (await tx.get(db.doc("admins/" + uid))).get("active") !== false ? uid : "";
  const stamp = { editor: "onestopshop", rev: 1, updated: now() };
  if (!person.exists) {
    const email = clean(row.clientEmail, 160).toLowerCase(),
      phone = clean(row.clientPhone, 50);
    const keys = [
      email ? "0:" + email : "",
      phone.replace(/\D/g, "") ? "1:" + phone.replace(/\D/g, "") : "",
    ]
      .filter(Boolean)
      .map((k) => db.doc("crmContactKeys/" + hash(k)));
    // Guest-supplied identifiers must never reserve an authoritative key used
    // for account linking or partner imports. Serialize new account collisions
    // on a separate, server-only review index, without storing contact data.
    const hints = keys.map(key => db.doc("crmIntakeReviewKeys/" + key.id));
    const locks = keys.length ? await tx.getAll(...keys, ...hints) : [];
    const conflict = locks.some((s) => s.exists && s.get("contact") !== crm.id);
    for (let i = 0; i < hints.length; i++) {
      if (!locks[keys.length + i].exists) tx.create(hints[i], {seen: true});
    }
    // Never transfer an existing contact or its marketing permissions based on supplied details.
    tx.create(crm, {
      ...stamp,
      uid: row.userId,
      name: clean(row.clientName, 140),
      email,
      phone,
      kind: "person",
      company: "",
      roles: ["Гость"],
      tags: conflict ? "Проверить совпадение" : "OneStopShop",
      preferences: "",
      contact: "",
    });
  }
  if (!prior.exists) {
    const data = {
      ...draft(row as any, (pipe.data() as typeof initial) || initial),
      ...stamp,
      source: campaign(row as any) || "OneStopShop",
      assigned: owner,
      amount,
      action: row.enquiryType==="purchase_inquiry" ? "Уточнить условия покупки и связаться с клиентом"
        : row.enquiryType==="service_enquiry" ? "Проверить условия услуги и связаться с клиентом"
        : "Проверить наличие и ответить гостю",
      note: clean(row.message, 1500),
      event: "intake",
    };
    tx.create(deal, data);
    tx.create(deal.collection("history").doc("intake"), data);
  }
  tx.create(marker, { at: now() });
  openLead(db, tx, id, row);
  alertOwner(db,tx,id,owner,"new");
}
const addressed = (row: DocumentData) => [row.userId, row.destinationId]
  .every(value => typeof value === "string" && /^[\w-]{1,128}$/.test(value))

/** Help requests and partner applications: the team must know, but they are not sales deals. */
export const supportRequest = (row: DocumentData) =>
  ["life_situation", "partner_application"].includes(row.enquiryType) && row.status === "new" && addressed(row)

/** Starts the response clock and alerts the operator. Creates no CRM contact or deal. */
export async function openSupport(db: Firestore, tx: Transaction, id: string, row: DocumentData, uid: string) {
  const marker = db.doc("resortIntake/" + id)
  if ((await tx.get(marker)).exists) return
  const owner = /^[a-zA-Z0-9_-]{1,128}$/.test(uid) && uid !== row.userId &&
    (await tx.get(db.doc("admins/" + uid))).get("active") !== false ? uid : ""
  tx.create(marker, { at: now() })
  openLead(db, tx, id, row)
  alertOwner(db, tx, id, owner, "new")
}
export const needsTeam = (row: DocumentData) => eligibleIntake(row) || supportRequest(row)

export function eligibleIntake(row: DocumentData) {
  return commercial(row) && row.status === "new" &&
    (!(row.enquiryType === "booking_inquiry" && row.propertyId === "layantara-villa-resort") ||
      /^enq_[a-f0-9]{64}$/.test(row.id)) &&
    addressed(row)
}

export async function registerIncoming(db: Firestore, id: string, uid: string) {
  if (!/^[\w-]{1,128}$/.test(id)) return
  await db.runTransaction(async tx => {
    const row = (await tx.get(db.doc("enquiries/" + id))).data()
    if (row && eligibleIntake(row)) await intake(db, tx, id, row, uid)
    else if (row && supportRequest(row)) await openSupport(db, tx, id, row, uid)
  })
}

// Replay only missed intake, never historical replies or supplier confirmations.
export async function recoverIncoming(db: Firestore, until: Date, resolveOwner = ownerUid) {
  const query = db.collection("enquiries")
    .where("createdAt", ">=", new Date(until.getTime() - 86400000))
    .where("createdAt", "<", until).orderBy("createdAt").limit(100)
  let page = await query.get()
  let uid: string | undefined
  let failures = 0
  while (page.size) {
    const candidates = page.docs.filter(doc => needsTeam(doc.data()))
    if (candidates.length) {
      const markers = await db.getAll(...candidates.map(doc => db.doc("resortIntake/" + doc.id)))
      for (const marker of markers) {
        if (marker.exists) continue
        try {
          uid ??= await resolveOwner()
          await registerIncoming(db, marker.id, uid)
        } catch { failures++ }
      }
    }
    if (page.size < 100) break
    page = await query.startAfter(page.docs[page.size-1]).get()
  }
  if (failures) throw new Error("CRM intake recovery incomplete")
}
// Recovery may happen long after the original transaction. Revalidate against
// the actual enquiry, not the editable notification or a contact identifier.
export function canRecoverAssignment(deal:DocumentData|undefined,source:DocumentData|undefined,owner:string){
  return !!owner && !!source?.userId && !!source.destinationId &&
    source.userId!==owner && source.status==="new" &&
    !!deal && deal.userId===source.userId && deal.destinationId===source.destinationId &&
    !deal.assigned && deal.rev===1 && deal.event==="intake" &&
    deal.editor==="onestopshop" && /^[a-h]$/.test(deal.stage);
}

export async function drainInbox(db: Firestore, id?: string, retryBy?: string) {
  const tasks = id
    ? await db.collection("resortOutbox").where("id", "==", id).get()
    : await db
        .collection("resortOutbox")
        .where("next", "<=", Date.now())
        .limit(40)
        .get();
  if (tasks.empty) return;
  const owner = await ownerUid();
  for (const task of tasks.docs) {
    const lease = randomUUID();
    const r = await db.runTransaction(async (tx) => {
      const s = await tx.get(task.ref),
        data = s.data();
      if (!data || !data.next || data.state === "sent") return;
      const retry = !!id && !!retryBy && ["pending","blocked","failed"].includes(data.state);
      if (data.next > Date.now() && (!retry || !retryWindow(data).canRetry)) return;
      // Do not send stale guest information after an enquiry has been erased.
      if (typeof data.id!=="string" || !/^[\w-]{1,128}$/.test(data.id) ||
          !(await tx.get(db.doc("enquiries/"+data.id))).exists) {
        tx.update(task.ref,{state:"suppressed",body:FieldValue.delete(),subject:FieldValue.delete(),
          next:FieldValue.delete(),lease:FieldValue.delete(),suppressedAt:now()});
        return;
      }
      tx.update(task.ref, {
        lease,
        // Remove legacy notification previews even when delivery is blocked.
        subject: FieldValue.delete(),
        body: FieldValue.delete(),
        lastAttempt: Date.now(),
        state: "sending",
        ...(retry ? {retryBy, retriedAt: now()} : {}),
        next: Date.now() + 120000,
        attempt: FieldValue.increment(1),
      });
      return data;
    });
    if (!r) continue;
    // A late worker must not overwrite the outcome of a newer lease.
    const checkpoint = (patch:DocumentData) => db.runTransaction(async tx=>{
      const latest=await tx.get(task.ref);
      if(latest.get("lease")!==lease) return false;
      tx.update(task.ref,patch);
      return true;
    });
    if (!r.bell && owner) {
      // Recover only untouched, unassigned intake deals after an Auth outage.
      // Never overwrite a manual reassignment, a closed case or a claimed deal.
      r.bell=await db.runTransaction(async tx=>{
        const ref=db.doc("crmOpportunities/"+r.id);
        const bell=db.doc("users/"+owner+"/notifications/"+task.id);
        const [deal,staff,prior,current,source]=await tx.getAll(
          ref,db.doc("admins/"+owner),bell,task.ref,db.doc("enquiries/"+r.id)
        );
        if(staff.get("active")===false || current.get("lease")!==lease || deal.get("userId")===owner)return false;
        if(canRecoverAssignment(deal.data(),source.data(),owner)){
          const update={...deal.data(),assigned:owner,rev:2,event:"owner_recovered",updated:now()};
          tx.update(ref,update);
          tx.create(ref.collection("history").doc("owner_recovered"),update);
        }
        if(!prior.exists)tx.create(bell,{
          id: task.id,
          read: false,
          createdAt: now(),
          kind: "enquiry_new",
          referenceId: r.id,
          titleRu: r.isNew?"Новая заявка":"Обновление заявки",
          titleEn: r.isNew?"New enquiry":"Enquiry updated",
          bodyRu: "Открыть CRM",
          bodyEn: "Open CRM",
        });
        tx.update(task.ref,{bell:true});
        return true;
      });
    }
    const {
      BREVO_API_KEY,
      RESORT_MAIL_FROM,
      RESORT_TELEGRAM_TOKEN,
      RESORT_TELEGRAM_CHAT,
    } = process.env;
    const telegramEnabled=!!(RESORT_TELEGRAM_TOKEN || RESORT_TELEGRAM_CHAT);
    let mailStatus = r.email ? "accepted" : "unconfigured";
    let chatStatus = r.telegram ? "accepted" : telegramEnabled ? "unconfigured" : "disabled";

    if (!r.email && r.mailRetryAt>Date.now()) {
      mailStatus="rate_limited";

    } else if (!r.email && BREVO_API_KEY && RESORT_MAIL_FROM) {
      const resp = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", redirect:"error",
        headers: {
          "api-key": BREVO_API_KEY,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          sender: { email: RESORT_MAIL_FROM },
          to: (await deskSettings(db)).emails.map(email => ({ email })),
          subject: r.isNew?"myUNO · Новая заявка":"myUNO · Обновление заявки",
          textContent: "Откройте заявку в CRM / Open in CRM: " + r.id,
          headers: { idempotencyKey: task.id },
        }),
        signal: AbortSignal.timeout(9000),
      }).catch(() => null);
      const receipt=await deliveryReceipt("mail",resp);
      mailStatus=receipt.status;
      r.mailRetryAt=receipt.retryAt;
      if (!await checkpoint({
        mailStatus, mailRetryAt:receipt.retryAt||FieldValue.delete(),
        ...(receipt.id ? {email:true,mailReceipt:receipt.id,body:FieldValue.delete()} : {})
      })) continue;
      if(receipt.id)r.email=true;
    }
    if (!r.telegram && r.chatRetryAt>Date.now()) {
      chatStatus="rate_limited";

    } else if (!r.telegram && RESORT_TELEGRAM_TOKEN && RESORT_TELEGRAM_CHAT) {
      const resp = await fetch(
        "https://api.telegram.org/bot" + RESORT_TELEGRAM_TOKEN + "/sendMessage",
        {
          method: "POST", redirect:"error",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            chat_id: RESORT_TELEGRAM_CHAT,
            ...(await telegramNotice(db, r.id, !!r.isNew)),
          }),
          signal: AbortSignal.timeout(8000),
        },
      ).catch(() => null);
      const receipt=await deliveryReceipt("chat",resp);
      chatStatus=receipt.status;
      r.chatRetryAt=receipt.retryAt;
      if (!await checkpoint({
        chatStatus, chatRetryAt:receipt.retryAt||FieldValue.delete(),
        ...(receipt.id ? {telegram:true,chatReceipt:receipt.id} : {})
      })) continue;
      if(receipt.id)r.telegram=true;
    }
    const {next}=retryWindow({...r,chatStatus});
    const complete=next===null;
    const blocked = !r.bell || mailStatus==="unconfigured" || chatStatus==="unconfigured";
    await checkpoint({
      lease: FieldValue.delete(),
      mailStatus, chatStatus,
      next: next ?? FieldValue.delete(),
      state: complete ? "sent" : blocked ? "blocked" : "failed",
      ...(r.email ? { body: FieldValue.delete() } : {}),
    });
  }
}
