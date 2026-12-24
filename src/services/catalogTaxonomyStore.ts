import type {FirestoreSdk,Sdk} from '../firebaseLazy';
import {dormantCatalogSections} from '../domain/catalogSections';
import {buildStorefrontLabels,editorialHierarchy} from '../domain/storefrontTaxonomy';
import {niches} from '../domain/marketHubs';
import {DEFAULT_TAXONOMIES_REGISTRY,SERVICE_GROUPS_META} from '../utils/platformRegistries';

const {propertyClasses,projectAmenities,unitAmenities,serviceCategories}=DEFAULT_TAXONOMIES_REGISTRY;
const taxonomy={propertyClasses,projectAmenities,unitAmenities,serviceCategories};
type Database=Sdk['db'];
type FS=Pick<FirestoreSdk,'doc'|'getDocFromServer'|'runTransaction'|'serverTimestamp'>;
const own=(row:object|undefined,id:string)=>!!row&&Object.prototype.hasOwnProperty.call(row,id);
function refs(db:Database,fs:FS) {
  const sections=dormantCatalogSections();
  return {sections,sectionRefs:sections.map(v=>fs.doc(db,'catalogVerticals',v.id)),
    taxonomyRef:fs.doc(db,'platformRegistries','taxonomies'),
    shelfRef:fs.doc(db,'platformRegistries','storefrontLabels'),
    hierarchyRef:fs.doc(db,'platformRegistries','catalogStructure')};
}
// Explicit server reads: a cached or fallback taxonomy must never be reported as stored.
export async function readCatalogTaxonomy(db:Database,fs:FS,artwork:readonly string[]) {
  const {sections,sectionRefs,taxonomyRef,shelfRef,hierarchyRef}=refs(db,fs);
  const [tax,shelf,hierarchy,...verticals]=await Promise.all([taxonomyRef,shelfRef,hierarchyRef,...sectionRefs].map(r=>fs.getDocFromServer(r)));
  const labels=buildStorefrontLabels(artwork,sections.map((v,i)=>verticals[i].exists()?{...v,...verticals[i].data()}:v));
  const storedTax=tax.data()?.payload;
  const storedLabels=shelf.data()?.payload?.labels;
  const missingSections=sections.filter((_,i)=>!verticals[i].exists()).map(v=>v.id);
  const missingTaxonomy=Object.keys(taxonomy).filter(id=>!own(storedTax,id));
  const missingLabels=Object.keys(labels).filter(id=>!own(storedLabels,id));
  return {missingSections,sectionCount:sections.length,missingTaxonomy,taxonomyCount:Object.keys(taxonomy).length,
    missingLabels,labelCount:Object.keys(labels).length,hierarchyPresent:hierarchy.exists(),
    taxonomyPresent:tax.exists(),shelfPresent:shelf.exists()};
}

// Run all reads before writes. Only create missing documents or add missing editorial fields.
// Security rules independently require admin. No offerings, supplier, commission or booking writes.
export async function initializeCatalogTaxonomy(db:Database,fs:FS,artwork:readonly string[]) {
  const {sections,sectionRefs,taxonomyRef,shelfRef,hierarchyRef}=refs(db,fs);
  await fs.runTransaction(db,async tx=>{
    const [tax,shelf,hierarchy,...verticals]=await Promise.all([taxonomyRef,shelfRef,hierarchyRef,...sectionRefs].map(r=>tx.get(r)));
    const labels=buildStorefrontLabels(artwork,sections.map((v,i)=>verticals[i].exists()?{...v,...verticals[i].data()}:v));
    sections.forEach((v,i)=>{
      if(!verticals[i].exists())tx.set(sectionRefs[i],{...v,createdAt:fs.serverTimestamp(),updatedAt:fs.serverTimestamp()});
    });
    const missingTax=Object.fromEntries(Object.entries(taxonomy).filter(([id])=>!own(tax.data()?.payload,id)));
    if(Object.keys(missingTax).length)tx.set(taxonomyRef,{id:'taxonomies',registryType:'taxonomies',updatedAt:fs.serverTimestamp(),payload:missingTax},{merge:true});
    const missingLabels=Object.fromEntries(Object.entries(labels).filter(([id])=>!own(shelf.data()?.payload?.labels,id)));
    if(Object.keys(missingLabels).length)tx.set(shelfRef,{id:'storefrontLabels',registryType:'taxonomies',updatedAt:fs.serverTimestamp(),payload:{labels:missingLabels}},{merge:true});
    if(!hierarchy.exists())tx.set(hierarchyRef,{id:'catalogStructure',registryType:'taxonomies',updatedAt:fs.serverTimestamp(),payload:{...editorialHierarchy,serviceGroups:SERVICE_GROUPS_META,niches:niches.map(([hub,slug,ru,en,key,value,photo])=>({hub,slug,ru,en,key,value,photo}))}});
  });
  return readCatalogTaxonomy(db,fs,artwork);
}
