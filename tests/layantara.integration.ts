import test from "node:test";
import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { importGuest, guestRecord } from "../server/layantaraSync";
test("Sync is idempotent and links repeated stays without merging names or opting into marketing", async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^127\.0\.0\.1:/);
  const app = initializeApp({ projectId: "demo-layantara" }, "test");
  try {
    const db = getFirestore(app);
    const first = guestRecord(
      {
        i: 0,
        id: "RES-1",
        status: "Confirmed",
        arrival: "2026-12-20",
        departure: "2026-12-26",
        units: ["V1"],
      },
      {
        names: [["direct", "Demo Guest"]],
        country: [],
        contact: [["guest@example.test"]],
        party: [],
        payment: [],
        services: [],
      },
    );
    const lock = db.doc("layantaraConfig/sync");
    await lock.set({token:"expired",until:Date.now()-1});
    await assert.rejects(importGuest(db, first, "expired"), /sync lease lost/);
    await lock.set({token:"current",until:Date.now()+120000});
    await assert.rejects(importGuest(db, first, "expired"), /sync lease lost/);
    assert.equal((await db.collection("layantaraStays").get()).size, 0);
    assert.equal((await db.collection("crmClients").get()).size, 0);
    await Promise.all([importGuest(db, first, "current"), importGuest(db, first, "current")]);
    await importGuest(db, { ...first, id: "RES-2" });
    await importGuest(db, { ...first, status: "Cancelled" });
    await importGuest(db, { ...first, id: "RES-3", name: "Someone Else" });
    const clients = await db.collection("crmClients").get();
    assert.equal(clients.size, 1);
    const rows = await db.collection("layantaraStays").get();
    assert.equal(rows.size, 3);
    assert.equal(rows.docs[0].get("status"), "Cancelled");
    assert.equal(rows.docs[1].get("clientId"), clients.docs[0].id);
    assert.equal(rows.docs[2].get("clientId"), "");
    assert.equal(clients.docs[0].get("marketingConsent"), undefined);
  } finally {
    await deleteApp(app);
  }
});

import { intake } from "../server/resortInbox";
import { resortStep } from "../server/resortFlow";
import { randomBytes } from "node:crypto";
test("Resort request creates one CRM trail, keeps net private and rejects stale or unauthorized actions", async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^127\.0\.0\.1:/);
  const app = initializeApp({ projectId: "demo-resort-flow" }, "flow");
  try {
    const db = getFirestore(app),
      id = "enq_" + randomBytes(20).toString("hex");
    const row = {
      id,
      userId: id,
      destinationId: "phuket",
      clientName: "Test",
      clientEmail: "",
      clientPhone: "",
      subjectTitle: "Layantara",
      message: "Test",
      status: "new",
      guests: 2,
    };
    await db.doc("enquiries/" + id).create(row);
    await db
      .doc("layantaraQuotes/" + id)
      .create({
        units: "B27",
        state: "requested",
        quote: { netSatang: 10000, grossSatang: 12000 },
        from: "2030-05-01",
        until: "2030-05-04",
      });
    const register = () =>
      db.runTransaction((tx) => intake(db, tx, id, row, "manager", 12000));
    await Promise.all([register(), register()]);
    assert((await db.doc("crmClients/u_" + id).get()).exists);
    assert.equal(
      (await db.doc("crmOpportunities/" + id).get()).get("amount"),
      12000,
    );
    assert.equal(
      (
        await db
          .collection("users/manager/notifications")
          .where("referenceId", "==", id)
          .get()
      ).size,
      1,
    );
    assert.equal(
      (await db.collection("resortOutbox").where("id", "==", id).get()).size,
      1,
    );
    const view = await resortStep(db, id, false, { id, step: "view" });
    assert(!JSON.stringify(view).includes("netSatang"));
    await assert.rejects(resortStep(db, "other", false, { id, step: "view" }));
    const claim = { id, step: "claim", revision: 0 };
    await assert.rejects(resortStep(db, id, false, claim));
    await resortStep(db, "manager", true, claim);
    await assert.rejects(resortStep(db, "manager", true, claim));
    await assert.rejects(
      resortStep(db, "manager", true, { id, step: "confirm", revision: 1 }),
    );
    await resortStep(db, "manager", true, {
      id,
      step: "reject",
      revision: 1,
      note: "Unavailable",
    });
    assert.equal(
      (await db.doc("crmOpportunities/" + id).get()).get("stage"),
      "lost",
    );
    assert(!(await db.doc("bookings/stay_" + id).get()).exists);
  } finally {
    await deleteApp(app);
  }
});

test('Guest withdrawals are scoped, auditable and require staff reconciliation after claim',async()=>{
 assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^127\.0\.0\.1:/);
 const app=initializeApp({projectId:'demo-resort-flow'},'withdraw')
 try{
  const db=getFirestore(app)
  for(const claimed of [false,true]){
   const id='enq_'+randomBytes(20).toString('hex')
   const row={id,userId:id,destinationId:'phuket',clientName:'Test',clientEmail:'',clientPhone:'',subjectTitle:'Layantara',message:'Request',status:'new',guests:2}
   await db.doc('enquiries/'+id).create(row)
   await db.doc('layantaraQuotes/'+id).create({units:'B27',state:'requested',from:'2030-05-01',until:'2030-05-04'})
   await db.runTransaction(tx=>intake(db,tx,id,row,'manager'))
   if(claimed)await resortStep(db,'manager',true,{id,step:'claim',revision:0})
   const req={id,step:'withdraw',revision:Number(claimed)}
   await assert.rejects(resortStep(db,'other',false,req))
   await resortStep(db,id,false,req)
   await assert.rejects(resortStep(db,id,false,req))
   if(claimed){
    const cancel={id,step:'cancel',revision:2,note:'Resort accepted'}
    await assert.rejects(resortStep(db,'manager',true,cancel))
    await assert.rejects(resortStep(db,id,false,{...cancel,verified:true}))
    await resortStep(db,'manager',true,{...cancel,verified:true})
   }
   assert.equal((await db.doc('enquiries/'+id).get()).get('status'),'closed')
   assert.equal((await db.doc('layantaraQuotes/'+id).get()).get('state'),'cancelled')
   assert.equal((await db.doc('crmOpportunities/'+id).get()).get('stage'),'lost')
  }
 }finally{await deleteApp(app)}
})
