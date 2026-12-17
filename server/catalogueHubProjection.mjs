import {projectCatalogueQueue} from './catalogueHubQueue.mjs';
export function projectCatalogueHub(result){const ranges=result?.valueRanges;if(!Array.isArray(ranges)||ranges.length!==3)throw Error('source_schema');return projectCatalogueQueue(...ranges.map(r=>r.values));}
