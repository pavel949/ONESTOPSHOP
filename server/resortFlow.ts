import {offerDeposit,sameQuote,reviewPrice} from './layantaraGuard'
import { shiftPlan } from '../src/domain/crmQueue';
import { resortThread } from '../src/domain/guestThread';
import {localRules} from './managedStock'
import {retryWindow} from './resortDeliveryReceipt';
import {allocationFit,parseCapacity,type Allocation} from '../src/domain/resortCapacity'
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import {
  canonical,
  availability,
  parseRates,
  serial,
  settlement,
  today,
} from "./layantaraModel";
import { guestRecord, readSource, loadPartnerRates } from "./layantaraSync";
import { loadLayantaraTerms } from "./layantaraTerms";
import { guestNight } from "../src/domain/layantaraTerms";
import { alertOwner, ownerUid, drainInbox } from "./resortInbox";
import villas from "../src/data/layantara.json";
import { resolveServerThbPerUsd } from "./paymentConfig";
import { isGuestUid } from "../src/domain/guestRequest";
const next: Record<string, string[]> = {
  claim: ["requested"],
  check: ["working", "review"],
  revise: ["working", "review"],
  review: ["working"],
  offer: ["review"],
  reprice: ["review"],
  accept: ["offered"],
  withdraw: ["requested", "working", "review", "offered", "accepted", "payment", "confirmed"],
  cancel: ["cancelling"],
  deposit: ["accepted"],
  confirm: ["payment"],
  reject: ["requested", "working", "review", "offered", "accepted", "payment"],
};
const stages: Record<string, string> = {
  claim: "working",
  review: "review",
  offer: "offered",
  reprice: "review",
  accept: "accepted",
  withdraw: "cancelling",
  cancel: "cancelled",
  deposit: "payment",
  confirm: "confirmed",
  reject: "declined",
  revise: "working",
};
const normalize = (s: string) =>
  String(s || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
export async function resortStep(
  db: Firestore,
  uid: string,
  admin: boolean,
  input: any,
) {
  const { id, step, revision } = input;
  if (typeof id !== "string" || !/^enq_[a-f0-9]{40}$/.test(id)) throw Error();
  const ref = db.doc("layantaraQuotes/" + id),
    thread = db.doc("enquiries/" + id);
  const [snap, caseSnap] = await db.getAll(ref, thread);
  const q = snap.data(),
    row = caseSnap.data();
  if (!q || !row || (!admin && row.userId !== uid)) throw Error();
  const rev = q.rev ?? 0;
  const view = {
    state: q.state,
    revision: rev,
    units: q.units,
    allocation:q.allocation,
    from: q.from,
    until: q.until,
    price: q.quote?.grossSatang ?? null,
    deposit: q.deposit,
    agreedDeposit:q.agreedDeposit,
    longStay:serial(q.until)-serial(q.from)>=30,
    terms: q.terms,
    voucher: q.state === "confirmed" ? q.voucher : undefined,
    guests: row.guests,
    category: q.units
      .split(", ")
      .map((u: string) => villas.find((c) => c.units.includes(u))?.name)
      .join(", "),
  };
  if (step === "retryDelivery") {
    if (!admin || revision !== rev) throw Error();
    await drainInbox(db,id,uid);
    return {ok:true};
  }
  if (step === "view") {
    if (!admin) return view;
    if (!(await db.doc("resortIntake/" + id).get()).exists) {
      const { intake } = await import("./resortInbox");
      const owner = await ownerUid();
      await db.runTransaction((tx) =>
        intake(db, tx, id, row, owner, q.quote?.grossSatang ?? 0),
      );
    }
    const delivery = (
      await db.collection("resortOutbox").where("id", "==", id).get()
    ).docs.map((d) => d.data());
    return {
      ...view,
      quote: q.quote,
      manager: q.manager,
      guestWithoutAccount: isGuestUid(row.userId),
      managedByOther: Boolean(q.manager && q.manager !== uid),
      ref: q.reference,
      adults: q.adults,
      children: q.children,
      paymentRef: q.paymentRef,
      deliveryIssues: [...new Set(delivery.flatMap(r=>[
        !r.bell && "CRM",
        !r.email && "Email · "+(r.mailStatus||r.state||"pending"),
        r.chatStatus && !["disabled","accepted"].includes(r.chatStatus) && "Telegram · "+r.chatStatus,
      ].filter(Boolean)))],
      canRetry: delivery.some(r=>retryWindow(r).canRetry),
      email: delivery.length > 0 && delivery.every((r) => r.email),
      bell: delivery.length > 0 && delivery.every((r) => r.bell),
    };
  }
  if (step === 'handover') {
    if (!admin || row.userId === uid || !resortThread({id, propertyId:row.propertyId, enquiryType:row.enquiryType}) ||
        !['requested','working','review','offered','accepted','payment','confirmed','cancelling'].includes(q.state)) throw Error();
    const plan = shiftPlan(input.manager, input.action, input.due, today());
    if (plan.assigned === row.userId) throw Error();
    const other = q.manager && q.manager !== uid;
    const owner = other ? await ownerUid() : '';
    await db.runTransaction(async tx => {
      const deal = db.doc('crmOpportunities/' + id);
      const [current, e, d, target, actor] = await tx.getAll(
        ref, thread, deal, db.doc('admins/' + plan.assigned), db.doc('admins/' + uid),
      );
      // Every quote step also increments the CRM revision. Compare both
      // records before moving the reservation and its follow-up together.
      if (!snap.updateTime?.isEqual(current.updateTime!) || !caseSnap.updateTime?.isEqual(e.updateTime!) ||
          !d.exists || !Number.isSafeInteger(input.dealRev) || d.get('rev') !== input.dealRev ||
          e.get('status') === 'closed' || d.get('userId') !== row.userId ||
          d.get('destinationId') !== row.destinationId || actor.get('active') === false ||
          target.get('active') === false || (!target.exists && uid !== plan.assigned)) throw Error();
      // Another administrator may recover a disabled manager's work. Otherwise
      // only the active reservation manager or verified platform owner may move it.
      if (other && owner !== uid && (await tx.get(db.doc('admins/' + q.manager))).get('active') !== false) throw Error();
      const stamp = FieldValue.serverTimestamp();
      const event = 'handover_' + (rev + 1);
      const value = {...d.data(), ...plan, editor:uid, event, updated:stamp, rev:input.dealRev + 1};
      tx.update(ref, {manager:plan.assigned, rev:rev+1, updatedAt:stamp});
      tx.set(deal, value);
      tx.create(deal.collection('history').doc(event), value);
      if (plan.assigned !== uid) {
        const key = 'stay_' + id + '_' + event;
        tx.create(db.doc('users/' + plan.assigned + '/notifications/' + key), {
          id:key, referenceId:id, createdAt:stamp, kind:'enquiry_new', read:false,
          titleRu:'Вам передали бронирование', titleEn:'Reservation assigned to you',
          bodyRu:'Откройте CRM', bodyEn:'Open CRM',
        });
      }
    });
    return {ok:true};
  }
  if (
    !Object.hasOwn(next, step) ||
    !next[step].includes(q.state) ||
    revision !== rev
  )
    throw Error();
  const decision = step === "accept" || step === "withdraw";
  // A guest without an account answers in WhatsApp. Staff record that answer with a note on
  // where and when it was given; a guest with an account always decides in person.
  const onBehalf = decision && admin && isGuestUid(row.userId);
  const accepting = decision && !onBehalf;
  if (onBehalf && !String(input.note || "").trim()) throw Error();
  if (
    accepting
      ? uid !== row.userId
      : !admin || uid === row.userId || (q.manager && q.manager !== uid)
  )
    throw Error();
  const manager = accepting ? (q.manager || "") : uid;
  const patch: any = { rev: rev + 1, state: stages[step], manager };
  const changes: any = {};
  const units: string[] = q.units.split(", ");
  const todayIso = today();
  // Guest markup and rate windows are operator data; without valid terms prices are on request.
  const terms = await loadLayantaraTerms(db);
  const markup = terms?.markupPercent ?? null;
  const stamp = FieldValue.serverTimestamp();
  const nights = serial(q.until) - serial(q.from);
  let message = "";
  let reference = "";
  let tariffRevision: number | undefined;
  const note = String(input.note || "")
    .trim()
    .slice(0, 500);
  if (step === "check" || step === "revise" || step === "review") {
    const [{ inventory:sourceInventory }, base, config] = await Promise.all([
      readSource(),
      loadPartnerRates(terms?.ratePeriods),
      db.doc("layantaraConfig/rates").get(),
    ]);
    const csv = config.get("csv");
    const {inventory,rates}=localRules(sourceInventory,[...(csv ? parseRates(csv) : []), ...base],config.get("managed"));
    tariffRevision = config.get("revision") ?? 0;
    const { options, minimum } = availability(
      inventory,
      rates,
      q.from,
      q.until,
      markup,
    );
    if (step === "check") return { options, minimum };
    const codes =
      step === "revise"
        ? String(input.units || "")
            .toUpperCase()
            .split(",")
            .map((x) => x.trim())
        : units;
    if (
      codes.length > 39 ||
      q.from < todayIso ||
      new Set(codes).size !== codes.length ||
      !codes.every((c) => options.some((o) => o.code === c))
    )
      throw Error();
    // Preserve the approved split across unit substitutions. Guests must review the revised offer.
    const allocation:Allocation[]|undefined=q.allocation?.map((r:Allocation,i:number)=>({...r,code:codes[i]}))
    if(allocation)patch.allocation=allocation
    patch.capacityStatus=allocationFit(parseCapacity(config.get('capacityCsv')??''),codes,q.from,q.until,q.adults,q.children,allocation)
    if(patch.capacityStatus==='exceeds')throw Error()
    const quote = settlement(rates, codes, q.from, q.until, markup);
    if (step === "review" && quote?.grossSatang !== q.quote?.grossSatang)
      throw Error();
    patch.quote = quote;
    patch.units = codes.join(", ");
    changes.unitName = patch.units;
    changes.subjectTitle = "Layantara Villa Resort · " + patch.units;
  }
  if(step==="reprice"){
    const [{inventory},base,limits]=await Promise.all([readSource(),loadPartnerRates(terms?.ratePeriods),db.doc("layantaraConfig/rates").get()])
    if(q.from<todayIso)throw Error()
    const csv=limits.get("csv")
    const live=localRules(inventory,[...(csv?parseRates(csv):[]),...base],limits.get("managed"))
    tariffRevision=limits.get("revision")??0
    patch.quote=reviewPrice(live.inventory,live.rates,units,q.from,q.until,markup)
    patch.priceRevision=tariffRevision
  }
  if (["offer", "accept", "deposit", "confirm"].includes(step)) {
    reference =
      step === "offer"
        ? String(input.reference || "")
            .trim()
            .toUpperCase()
        : q.reference;
    if (!/^RES-\d+$/.test(reference) || q.from < todayIso) throw Error();
    const { inventory, values } = await readSource(true);
    const found = inventory.bookings.find((b) => b.id === reference);
    if (
      !found ||
      !["Pending", "Confirmed"].includes(found.status) ||
      found.arrival !== q.from ||
      found.departure !== q.until ||
      found.units.length !== units.length ||
      !units.every((u) => found.units.includes(u) && inventory.active.has(u))
    )
      throw Error();
    if (
      values.closures.some(
        ([code, start, end]) =>
          units.includes(canonical(String(code))) &&
          Number(start) < serial(q.until) &&
          Number(end) > serial(q.from),
      )
    )
      throw Error();
    if (
      inventory.bookings.some(
        (b) =>
          b.id !== reference &&
          b.status !== "Cancelled" &&
          b.arrival < q.until &&
          b.departure > q.from &&
          b.units.some((u: string) => units.includes(u)),
      )
    )
      throw Error();
    const limits=await db.doc("layantaraConfig/rates").get()
    const managed=limits.get('managed')
    if(units.some(code=>managed?.[code]?.blocks?.some((span:{from:string;until:string})=>span.from<q.until&&span.until>q.from)))throw Error()
    tariffRevision=limits.get("revision")??0
    const fit=allocationFit(parseCapacity(limits.get('capacityCsv')??''),units,q.from,q.until,q.adults,q.children,q.allocation)
    const guest = guestRecord(found, values);
    if(fit==='exceeds'||(fit==='review'&&(!guest.adults||Number(guest.adults)!==q.adults||Number(guest.children||0)!==q.children)))throw Error()
    const sameEmail = guest.email && guest.email === normalize(row.clientEmail);
    const samePhone =
      guest.phone &&
      guest.phone.replace(/\D/g, "") ===
        String(row.clientPhone).replace(/\D/g, "");
    if (!sameEmail && !samePhone) throw Error();
    if (guest.adults && q.adults != null && Number(guest.adults) !== q.adults)
      throw Error();
    if (
      guest.children &&
      q.children != null &&
      Number(guest.children) !== q.children
    )
      throw Error();
    if (step === "offer") {
      if (!note) throw Error();
      // Freeze the offered financial terms through acceptance and fulfilment.
      // Before issue, reject even an equal gross if the cost split changed.
      const base=await loadPartnerRates(terms?.ratePeriods)
      const csv=limits.get("csv")
      const live=localRules(inventory,[...(csv?parseRates(csv):[]),...base],managed)
      const price=reviewPrice(live.inventory,live.rates,units,q.from,q.until,markup)
      if(!sameQuote(price,q.quote))throw Error("quote_changed")
      patch.priceRevision=tariffRevision
      patch.reference = reference;
      patch.terms = note;
      if (!q.quote) {
        const net = Number(input.net);
        if (!Number.isSafeInteger(net) || net <= 0 || net > 800000000000)
          throw Error();
        const gross = guestNight(markup, net);
        if (gross === null) throw Error("missing_terms");
        patch.quote = {
          netSatang: net,
          grossSatang: gross,
          commissionSatang: gross - net,
          currency: "THB",
          markupPercent: markup!,
        };
      }
      patch.agreedDeposit=offerDeposit(q.from,q.until,(patch.quote??q.quote).grossSatang,input.deposit)
      message =
        "Предложение / Offer · " +
        q.units +
        " · " +
        q.from +
        " — " +
        q.until +
        " · " +
        ((patch.quote ?? q.quote).grossSatang / 100).toFixed(2) +
        " THB\nПредоплата / Deposit · " + (patch.agreedDeposit/100).toFixed(2) + " THB\n" +
        note;
    }
    if (step === "accept")
      message = "Предложение принято гостем / Guest accepted the offer" + (onBehalf ? " · " + note : "");
    if (step === "deposit") {
      if (
        !Number.isSafeInteger(input.deposit) ||
        input.deposit <= 0 ||
        input.deposit > q.quote.grossSatang ||
        (q.agreedDeposit!=null&&input.deposit!==q.agreedDeposit) ||
        !note
      )
        throw Error();
      patch.deposit = input.deposit;
      message =
        "Предоплата / Prepayment · " +
        (input.deposit / 100).toFixed(2) +
        " THB\n" +
        note;
    }
    if (step === "confirm") {
      if (
        found.status !== "Confirmed" ||
        !note ||
        input.verified !== true ||
        !q.deposit || (q.agreedDeposit!=null&&q.deposit!==q.agreedDeposit)
      )
        throw Error();
      patch.paymentRef = note;
      patch.voucher = "OSS-" + id.slice(4, 16).toUpperCase();
      message =
        "Бронирование подтверждено / Booking confirmed · " +
        patch.voucher +
        " · Layantara Villa Resort · " +
        q.units +
        " · " +
        q.from +
        " — " +
        q.until +
        " · " +
        (q.quote.grossSatang / 100).toFixed(2) +
        " THB";
      changes.relatedBookingId = "stay_" + id;
      changes.status = "scheduled";
    }
  }
  if (step === "withdraw") {
    if (q.state === "confirmed" && q.from <= todayIso) throw Error();
    patch.cancelFrom = q.state;
    if (q.state === "requested" && !q.reference) {
      patch.state = "cancelled";
      changes.status = "closed";
      message = "Гость отозвал заявку / Guest withdrew the request" + (onBehalf ? " · " + note : "");
    } else {
      message = "Гость запросил отмену. Ожидаем ответа курорта / Guest requested cancellation. Awaiting resort confirmation" + (onBehalf ? " · " + note : "");
    }
  }
  if (step === "reject" || step === "cancel") {
    if (step === "cancel" && input.verified !== true) throw Error();
    if (step === "cancel" && q.cancelFrom === "confirmed" && !q.reference) throw Error();
    if (!note) throw Error();
    if (q.reference) {
      const { inventory } = await readSource();
      if (
        !inventory.bookings.some(
          (b) => b.id === q.reference && b.status === "Cancelled" &&
            b.arrival === q.from && b.departure === q.until &&
            b.units.length === units.length && units.every(u=>b.units.includes(u)),
        )
      )
        throw Error();
    }
    message = (step === "cancel" ? "Отмена подтверждена / Cancellation confirmed · " : "Заявка отклонена / Request declined · ") + note;
    if (step === "cancel") patch.voucher = FieldValue.delete();
    changes.status = "closed";
  }
  const owner = await ownerUid();
  const liveThbPerUsd = step === "confirm" ? await resolveServerThbPerUsd(db) : 0;
  await db.runTransaction(async (tx) => {
    const deal = db.doc("crmOpportunities/" + id);
    const [current, e, d] = await tx.getAll(ref, thread, deal);
    if (
      !snap.updateTime?.isEqual(current.updateTime!) ||
      !e.exists || !caseSnap.updateTime?.isEqual(e.updateTime!) ||
      !d.exists ||
      e.get("status") === "closed"
    )
      throw Error();
    if (
      tariffRevision !== undefined &&
      ((await tx.get(db.doc("layantaraConfig/rates"))).get("revision") ?? 0) !==
        tariffRevision
    )
      throw Error();
    if (step === "cancel" && q.cancelFrom === "confirmed") {
      const booking = db.doc("bookings/stay_" + id);
      const [stay, link] = await tx.getAll(booking,db.doc("resortLinks/"+q.reference));
      if(!stay.exists || stay.get("status")!=="active" || stay.get("arrivedAt") ||
        stay.get("sourceEnquiry")!==id || stay.get("externalReservation")!==q.reference ||
        stay.get("userId")!==row.userId || link.get("id")!==id || link.get("uid")!==row.userId) throw Error();
      tx.update(booking,{status:"cancelled",cancellationReason:note,updatedAt:stamp});
    }
    if (reference) {
      const link = db.doc("resortLinks/" + reference);
      const prior = await tx.get(link);
      if (prior.exists && prior.get("id") !== id) throw Error();
      tx.set(link, { id, uid: row.userId, at: stamp });
    }
    const event = "step" + patch.rev;
    const value = {
      ...d.data(),
      assigned: manager || d.get("assigned") || "",
      currency: "THB",
      amount:
        (patch.quote === undefined ? q.quote : patch.quote)?.grossSatang ?? 0,
      rev: d.get("rev") + 1,
      updated: stamp,
      editor: uid,
      event,
      action: (
        {
          working: "Проверить наличие",
          review: "Получить номер RES от курорта",
          offered: "Получить ответ гостя",
          accepted: "Запросить предоплату",
          payment: "Проверить поступление оплаты",
          confirmed: "Подготовить заезд",
          cancelling: "Сверить отмену и расчёты с курортом",
          cancelled: "",
          declined: "",
        } as Record<string, string>
      )[patch.state],
      ...(step === "confirm"
        ? { stage: "won" }
        : step === "reject" || patch.state === "cancelled"
          ? { stage: "lost", due: "", reason: note.slice(0, 240) || "Гость отозвал заявку" }
          : {}),
    };
    tx.set(deal, value);
    tx.create(deal.collection("history").doc(event), value);
    tx.update(ref, { ...patch, updatedAt: stamp });
    if (message) {
      changes.messages = [
        ...(e.get("messages") || []),
        {
          senderRole: accepting ? "client" : "admin",
          senderName: accepting ? row.clientName : "myUNO",
          sentAtText: todayIso,
          text: message,
        },
      ];
      changes.status ??= accepting ? "new" : "replied";
      if (!accepting) {
        const key = "msg_" + id + "_" + changes.messages.length;
        tx.set(db.doc("users/" + row.userId + "/notifications/" + key), {
          id: key,
          read: false,
          kind: "enquiry_message",
          referenceId: id,
          createdAt: stamp,
          titleRu: "Layantara Villa Resort",
          titleEn: "Layantara Villa Resort",
          bodyRu: "Новое сообщение по заявке",
          bodyEn: "New message about your request",
        });
      }
    }
    tx.update(thread, { ...changes, updatedAt: stamp });
    alertOwner(db,tx,id,owner,event);
    if (step === "confirm") {
      const totalAmount = Number(
        (q.quote.grossSatang / 100 / liveThbPerUsd).toFixed(2),
      );
      tx.create(db.doc("bookings/" + changes.relatedBookingId), {
        id: changes.relatedBookingId,
        userId: row.userId,
        stayId: row.propertyId,
        stayTitle: row.subjectTitle,
        stayOwnerId: owner || manager,
        destinationId: row.destinationId,
        clientName: row.clientName,
        clientEmail: row.clientEmail,
        durationMonths: nights,
        durationUnit: "days",
        monthlyRate: totalAmount / nights,
        totalAmount,
        currencyCode: "USD",
        grossSatang: q.quote.grossSatang,
        guestsCount: row.guests,
        status: "active",
        checkInDate: q.from,
        checkOutDate: q.until,
        createdAt: stamp,
        updatedAt: stamp,
        notes: message,
        externalReservation: reference,
        sourceEnquiry: id,
      });
    }
  });
  await drainInbox(db, id).catch(() => {});
  return { ok: true };
}
