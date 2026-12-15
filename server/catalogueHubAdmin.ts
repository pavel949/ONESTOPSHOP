import type { Express, Request } from 'express';
import { getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { makeCatalogueHubHandler } from './catalogueHubHandler.mjs';
import { GoogleAuth } from 'google-auth-library';
import { isLedgerAdmin } from './ledger';
import { projectCatalogueHub } from './catalogueHubProjection.mjs';

const scopes = ['https://www.googleapis.com/auth/spreadsheets.readonly'];
const google = new GoogleAuth({ scopes });
const ranges = ["'Предложения'!A1:X","'Тарифы'!A1:H","'Коммерческие условия'!A1:F"];

// Keep revocation checks local to this private endpoint; do not change the shared ledger.
async function requireCatalogueUser(req: Request) {
  const header=req.headers.authorization??'';
  const app=getApps().find(a=>a.name==='ledger');
  if(!app||!header.startsWith('Bearer ')||!header.slice(7))return null;
  try {
    const user=await getAuth(app).verifyIdToken(header.slice(7),true);
    return user.email_verified?{uid:user.uid,email:user.email}:null;
  } catch {return null;}
}

export function registerCatalogueHubAdmin(app: Express) {
  app.get('/api/admin/catalogue-hub', makeCatalogueHubHandler({
    requireUser:requireCatalogueUser,
    isAdmin: isLedgerAdmin,
    ownerUids: () => (process.env.CATALOGUE_HUB_OWNER_UIDS ?? '').split(',').map(s=>s.trim()).filter(Boolean),
    async readOffers() {
      const sheet = process.env.CATALOGUE_HUB_SPREADSHEET_ID ?? '';
      if (!/^[a-zA-Z0-9_-]{20,100}$/.test(sheet)) throw Error('catalogue_source_unavailable');
      const endpoint = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${sheet}/values:batchGet`);
      endpoint.searchParams.set('valueRenderOption','UNFORMATTED_VALUE');
      for (const range of ranges) endpoint.searchParams.append('ranges',range);
      const reader = await google.getClient();
      const upstream = await reader.request({url:endpoint.toString(),timeout:8000});
      return projectCatalogueHub(upstream.data);
    }
  }));
}
