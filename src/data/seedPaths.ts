import {
  buildSeedCatalogOfferings,
  buildSeedCharters,
  buildSeedInvestments,
  buildSeedProperties,
  buildSeedProviders,
  buildSeedStaffRoster,
  buildSeedStays,
  buildSeedStructure,
} from './seedCatalog';

/**
 * Firestore paths of every document the demo seed creates (collection, id[, subcollection, id]).
 * Ids are deterministic, so the demo catalog can be removed without touching records a team
 * added by hand. Destinations and vertical definitions are configuration, not demo content,
 * and are left alone.
 */
export function seedDocumentPaths(): string[][] {
  const owner = 'seed_owner';
  const paths: string[][] = [];
  buildSeedStays(owner).forEach((x) => paths.push(['stays', x.id]));
  buildSeedProviders(owner).forEach((x) => paths.push(['serviceProviders', x.id]));
  buildSeedInvestments(owner).forEach((x) => paths.push(['investmentProperties', x.id]));
  buildSeedCharters(owner).forEach((x) => paths.push(['charters', x.id]));
  buildSeedCatalogOfferings(owner).forEach((x) => paths.push(['catalogOfferings', x.id]));
  buildSeedStaffRoster().forEach((x) => paths.push(['staffRoster', x.id]));
  const structure = buildSeedStructure(owner);
  structure.unitTypes.forEach((x) => paths.push(['properties', x.propertyId, 'unitTypes', x.id]));
  structure.phases.forEach((x) => paths.push(['properties', x.propertyId, 'phases', x.id]));
  structure.buildings.forEach((x) => paths.push(['properties', x.propertyId, 'buildings', x.id]));
  structure.units.forEach((x) => paths.push(['properties', x.propertyId, 'units', x.id]));
  buildSeedProperties(owner).forEach((x) => paths.push(['properties', x.id]));
  return paths;
}

// Use the same exact, collection-scoped IDs as seed/purge. Never hide a whole prefix.
let reserved: Set<string> | undefined;
export function isDemoDocument(collection: string, id: string): boolean {
  reserved ??= new Set(seedDocumentPaths().filter(path => path.length === 2).map(path => path.join('/')));
  return reserved.has(collection + '/' + id);
}
