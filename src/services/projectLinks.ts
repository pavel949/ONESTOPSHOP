import type { OwnershipType, DealMode } from '../types';
import {
  collection,
  doc,
  getDocsFromServer,
  runTransaction,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';

export type ProjectLink = {
  guideId: string;
  propertyId: string;
  completed: boolean;
};
export async function fetchProjectLinks(
  db: Firestore,
): Promise<Record<string, ProjectLink>> {
  const rows = await getDocsFromServer(collection(db, 'projectLinks'));
  return Object.fromEntries(
    rows.docs.map((d) => [d.id, d.data() as ProjectLink]),
  );
}

export async function linkProject(
  db: Firestore,
  guideId: string,
  propertyId: string,
  create?: {
    ownerId: string;
    ownershipType: OwnershipType;
    dealMode: DealMode;
    assetOrigin?: string;
  },
) {
  const forward = doc(db, 'projectLinks', guideId);
  const reverse = doc(db, 'projectLinkKeys', propertyId);
  await runTransaction(db, async (tx) => {
    const [guide, property, link, key] = await Promise.all([
      tx.get(doc(db, 'destinationReferences', guideId)),
      tx.get(doc(db, 'properties', propertyId)),
      tx.get(forward),
      tx.get(reverse),
    ]);
    if (
      link.exists() ||
      key.exists() ||
      guide.get('section') !== 'homes' ||
      guide.get('destinationId') !== 'phuket'
    )
      throw new Error('Cannot bind this project');
    if (create) {
      if (property.exists() || propertyId !== guideId)
        throw new Error('Already exists');
      const source = guide.data()!;
      // Directory photographs are bundled public paths. Resolve them before publication.
      const photo=(path:string)=>{
        if(!path || !/^(https:\/\/|\/(?!\/))/.test(path))throw Error('Invalid project photo')
        const url=new URL(path,create.assetOrigin??globalThis.location?.origin)
        if(url.protocol!=='https:'||url.username||url.password)throw Error('HTTPS project photo required')
        return url.href
      }
      const target = doc(db, 'properties', propertyId);
      const stamp = {
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        ownerId: create.ownerId,
      };
      tx.set(target, {
        ...stamp,
        id: propertyId,
        destinationId: 'phuket',
        title: source.title,
        propertyClass: source.propertyClass,
        listingScope: 'portfolio_in_project',
        area: source.area,
        address: source.address,
        ownershipType: create.ownershipType,
        ...(source.developerRole === 'operator'
          ? {}
          : {
              developerId: source.developerId,
              developerOrBrand: source.developerOrBrand,
            }),
        dealModes: [create.dealMode],
        minPricePerNight: 0,
        minPricePerMonth: 0,
        minSalePrice: 0,
        occupancyRate: 0,
        adr: 0,
        rating: 0,
        amenities: source.amenities.slice(0, 32),
        unitSummaries: [],
        managedByTeam: false,
        galleryImages: source.galleryImages.slice(0, 16).map(photo),
        image: photo(source.image),
        ...(source.coordinates ? { coordinates: source.coordinates } : {}),
        projectSpecs: source.projectSpecs,
        description: source.description,
        approvalStatus: 'approved',
      });
      const buildings = (source.residentialBuildings || []).filter(
        (b: { label?: string }) => b.label?.trim(),
      );
      if (buildings.length > 100) throw new Error('Use the building import');
      buildings.forEach(
        (building: { label: string; floors?: number }, i: number) => {
          const id = 'building_' + (i + 1);
          tx.set(doc(target, 'buildings', id), {
            ...stamp,
            id,
            propertyId,
            name: building.label,
            ...(building.floors ? { floors: building.floors } : {}),
          });
        },
      );
    } else if (
      property.get('destinationId') !== 'phuket' ||
      property.get('approvalStatus') !== 'approved' ||
      (property.get('developerId') &&
        property.get('developerId') !== guide.get('developerId'))
    )
      throw new Error('Project not available or developer mismatch');
    tx.set(forward, { guideId, propertyId, completed: false });
    tx.set(reverse, { guideId, propertyId });
  });
}

export async function confirmHandover(
  db: Firestore,
  guideId: string,
  uid: string,
  note: string,
) {
  const evidence = note.trim();
  if (evidence.length < 5 || evidence.length > 300)
    throw new Error('Missing handover evidence');
  const link = doc(db, 'projectLinks', guideId);
  await runTransaction(db, async (tx) => {
    const state = await tx.get(link);
    if (state.get('completed') !== false)
      throw new Error('Handover already completed');
    const project = await tx.get(
      doc(db, 'properties', state.get('propertyId')),
    );
    if (project.get('approvalStatus') !== 'approved')
      throw new Error('Project unavailable');
    tx.set(doc(db, 'projectHandovers', guideId), {
      confirmedBy: uid,
      evidence,
      confirmedAt: serverTimestamp(),
    });
    tx.update(link, { completed: true });
  });
}
