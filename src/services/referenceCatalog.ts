import {
  doc,
  serverTimestamp,
  runTransaction,
  type Firestore,
} from 'firebase/firestore';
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
        propertyClass: p.propertyClass ?? 'condo',
        projectSpecs: p.specifications,
        amenities: p.amenities,
      }
    : undefined;
  const { images, name, source, sources, lat, lng, project, ...other } = item;
  // Older restaurant and flower exports may still include supplier contacts.
  if (section !== 'homes') {
    delete other.businessPhone;
    delete other.menuUrl;
    delete other.website;
    delete other.supplier;
    delete other.supplierId;
  }
  return {
    ...other,
    ...fields,
    source: section === 'homes' ? source : '',
    title: name,
    destinationId: 'phuket',
    area: item.area ?? 'Bangtao',
    section,
    mode: 'enquiry',
    reviewedOn,
    galleryImages: images,
    image: images[0],
    googleMapsUri: directions(
      section === 'homes' ? item : { ...item, supplier: undefined },
    ),
    ...(lat != null && lng != null ? { coordinates: { lat, lng } } : {}),
    ...(project
      ? {
          developerId: project.developerId,
          developerRole: project.developerRole ?? 'developer',
          details: project.details ?? [],
          developerWebsite: project.developerWebsite,
          developerDescription: project.developerDescription,
          developerDescriptionEn: project.developerDescriptionEn,
          residentialBuildings: Array.from(
            { length: project.specifications.buildings },
            (_, index) => ({
              ...(project.buildingLabels?.[index]
                ? { label: project.buildingLabels[index] }
                : { position: index + 1 }),
              floors: project.specifications.floors,
            }),
          ),
          minAreaSqm: project.minAreaSqm,
          maxAreaSqm: project.maxAreaSqm,
          bedroomRange: project.bedroomRange,
          amenitiesEn: project.amenitiesEn,
          nearby: project.nearby,
          nearbyEn: project.nearbyEn,
        }
      : {}),
    sources:
      section !== 'homes'
        ? []
        : [
            ...new Set(
              [item.source, ...(sources || []), ...(p?.sources || [])].filter(
                Boolean,
              ),
            ),
          ],
  };
}
export const references = (Object.keys(bangGuide) as Section[]).flatMap(
  (section) => bangGuide[section].map((item) => referenceRecord(section, item)),
);
export const referenceDevelopers = Array.from(
  new Map(
    bangGuide.homes
      .map((h) => h.project)
      .filter((p) => p.developerRole !== 'operator')
      .map((p) => [
        p.developerId,
        {
          id: p.developerId,
          name: p.developerOrBrand,
          destinationId: 'phuket',
          status: 'published',
          ...(p.developerId === 'sansiri'
            ? { foundedYear: 1984 }
            : p.developerId === 'rhom-bho-property'
              ? { foundedYear: 1989 }
              : {}),
          website: p.developerWebsite,
          trackRecordSummary: p.developerDescriptionEn,
          trackRecordSummaryRu: p.developerDescription,
        },
      ]),
  ).values(),
);
export async function importReferences(db: Firestore) {
  const entries = [
    ...references.map((row) => ({
      ref: doc(db, 'destinationReferences', row.id),
      row,
    })),
    ...referenceDevelopers.map((profile) => ({
      ref: doc(db, 'developers', profile.id),
      row: {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    })),
  ];
  return runTransaction(db, async (tx) => {
    const snapshots = await Promise.all(entries.map(({ ref }) => tx.get(ref)));
    let added = 0;
    snapshots.forEach((s, i) => {
      if (!s.exists()) {
        tx.set(entries[i].ref, entries[i].row);
        added++;
      }
    });
    return added;
  });
}
