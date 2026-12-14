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
    await Promise.all([importGuest(db, first), importGuest(db, first)]);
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
