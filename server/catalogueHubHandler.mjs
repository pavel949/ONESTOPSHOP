import {authorizeCatalogueViewer} from './catalogueHubAccess.mjs';
export function makeCatalogueHubHandler({requireUser, isAdmin, ownerUids, readOffers, nativeReviewAvailable=false}) {
  return async (req,res) => {
    res.set('Cache-Control','private, no-store');
    res.set('Vary','Authorization');
    try {
      const access={readIdentity:()=>requireUser(req),ownerUids,isAdmin};
      const first=await authorizeCatalogueViewer(access);
      if (!first.viewer) return res.sendStatus(first.status);
      const offers=await readOffers(first.viewer);
      const last=await authorizeCatalogueViewer(access,first.viewer.uid);
      if (!last.viewer) return res.sendStatus(last.status);
      return res.json({offers,nativeReviewAvailable:nativeReviewAvailable===true});
    } catch {
      return res.status(503).json({code:'catalogue_source_unavailable'});
    }
  };
}