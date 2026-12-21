import {drainInbox} from "../server/resortInbox";
import { initLedger, ledgerDb } from "../server/ledger";
import { syncGuests, readSource, loadPartnerRates } from "../server/layantaraSync";
import { loadLayantaraTerms } from "../server/layantaraTerms";
async function run() {
  if (!process.argv.includes("--apply")) {
    const { inventory } = await readSource();
    console.log({
      rates: (await loadPartnerRates((await loadLayantaraTerms(initLedger() ? ledgerDb() : null))?.ratePeriods)).length,
      units: inventory.active.size,
      reservations: inventory.bookings.length,
      days: inventory.end - inventory.start,
    });
    return;
  }
  if (!initLedger() || !ledgerDb() || process.env.LAYANTARA_CRM_SYNC !== "true")
    throw Error();
  await drainInbox(ledgerDb()!);
  console.log(await syncGuests(ledgerDb()!));
}
run().catch(() => {
  console.error(
    "Layantara sync unavailable. Check access, source headers and sync configuration.",
  );
  process.exitCode = 1;
});
