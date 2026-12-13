import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import {
  bangGuide,
  directions,
  reviewedOn,
  type Section,
} from '../data/bangGuide';
import type { BangCard } from '../data/bangTypes';
import type { PropertyComplex } from '../types';

// A reference shares property fields but is never an available unit or a financial quote.
type ReferenceProject = Pick<
  PropertyComplex,
  'developerOrBrand' | 'propertyClass' | 'projectSpecs' | 'amenities'
>;
export function referenceRecord(section: Section, item: BangCard) {
  const p = item.project;
  if (section === 'homes' && !p) throw Error('Missing project facts');
  const fields: ReferenceProject | undefined = p
    ? {
        developerOrBrand: p.developerOrBrand,
        propertyClass: 'condo',
        projectSpecs: p.specifications,
        amenities: p.amenities,
      }
    : undefined;
  const { images, name, sources, lat, lng, project, ...other } = item;
  return {
    ...other,
    ...fields,
    title: name,
    destinationId: 'phuket',
    area: 'Bangtao',
    section,
    mode: 'enquiry',
    reviewedOn,
    galleryImages: images,
    image: images[0],
    googleMapsUri: directions(item),
    ...(lat != null && lng != null ? { coordinates: { lat, lng } } : {}),
    ...(project
      ? {
          developerId: project.developerId,
          developerWebsite: project.developerWebsite,
          developerDescription: project.developerDescription,
          developerDescriptionEn: project.developerDescriptionEn,
          residentialBuildings: (project.buildingLabels || []).map((label) => ({
            label,
            floors: project.specifications.floors,
          })),
          minAreaSqm: project.minAreaSqm,
          maxAreaSqm: project.maxAreaSqm,
          bedroomRange: project.bedroomRange,
          amenitiesEn: project.amenitiesEn,
          nearby: project.nearby,
          nearbyEn: project.nearbyEn,
        }
      : {}),
    sources: [
      ...new Set([item.source, ...(sources || []), ...(p?.sources || [])]),
    ],
  };
}
export const references = (Object.keys(bangGuide) as Section[]).flatMap(
  (section) => bangGuide[section].map((item) => referenceRecord(section, item)),
);
export async function importReferences(db: Firestore) {
  const refs = references.map((row) =>
    doc(db, 'destinationReferences', row.id),
  );
  return runTransaction(db, async (tx) => {
    const snapshots = await Promise.all(refs.map((r) => tx.get(r)));
    let added = 0;
    snapshots.forEach((s, i) => {
      if (!s.exists()) {
        tx.set(refs[i], references[i]);
        added++;
      }
    });
    return added;
  });
}
