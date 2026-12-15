import type { Express, Request } from 'express';
import { getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { makeCatalogueHubHandler } from './catalogueHubHandler.mjs';
import { readCatalogueIdentity } from './catalogueHubIdentity.mjs';
import { GoogleAuth } from 'google-auth-library';
import { isLedgerAdmin } from './ledger';
import { projectCatalogueQueue } from './catalogueHubQueue.mjs';
import { readStableCatalogueSource } from './catalogueHubSource.mjs';

const scopes = ['https://www.googleapis.com/auth/spreadsheets.readonly'];
const google = new GoogleAuth({ scopes });

// Keep revocation checks local to this private endpoint; do not change the shared ledger.
async function requireCatalogueUser(req: Request) {
  const app=getApps().find(a=>a.name==='ledger');
  return app?readCatalogueIdentity(getAuth(app),req.headers.authorization??''):null;
}

export function registerCatalogueHubAdmin(app: Express) {
  app.get('/api/admin/catalogue-hub', makeCatalogueHubHandler({
    requireUser:requireCatalogueUser,
    isAdmin: isLedgerAdmin,
    ownerUids: () => (process.env.CATALOGUE_HUB_OWNER_UIDS ?? '').split(',').map(s=>s.trim()).filter(Boolean),
    async readOffers() {
      const sheet = process.env.CATALOGUE_HUB_SPREADSHEET_ID ?? '';
      if (!/^[a-zA-Z0-9_-]{20,100}$/.test(sheet)) throw Error('catalogue_source_unavailable');
      const token=await google.getAccessToken();
      return readStableCatalogueSource({spreadsheetId:sheet,accessToken:token,project:(offers:unknown[][],tariffs:unknown[][],terms:unknown[][])=>projectCatalogueQueue(offers,tariffs,terms,'oss')});
    }
  }));
}
