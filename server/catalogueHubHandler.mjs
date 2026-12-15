export function makeCatalogueHubHandler({requireUser, isAdmin, ownerUids, readOffers}) {
  return async (req,res) => {
    res.set('Cache-Control','private, no-store');
    res.set('Vary','Authorization');
    try {
      const viewer=await requireUser(req);
      if (!viewer) return res.sendStatus(401);
      if (!ownerUids().includes(viewer.uid) || !await isAdmin(viewer)) return res.sendStatus(403);
      const offers=await readOffers();
      if (!ownerUids().includes(viewer.uid) || !await isAdmin(viewer)) return res.sendStatus(403);
      return res.json({offers,nativeReviewAvailable:false});
    } catch {
      return res.status(503).json({code:'catalogue_source_unavailable'});
    }
  };
}