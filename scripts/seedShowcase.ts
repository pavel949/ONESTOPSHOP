// Seed the home-page showcase: catalog verticals, Phuket offers and sample reviews.
// Data lives in src/data/seedShowcase.ts. Every seeded document carries sample: true.
//
//   npx tsx scripts/seedShowcase.ts                 # plan only: counts, nothing is written
//   npx tsx scripts/seedShowcase.ts --apply         # write missing documents (idempotent)
//   npx tsx scripts/seedShowcase.ts --apply --replace   # also overwrite existing sample rows
//
// Emulator: FIRESTORE_EMULATOR_HOST=127.0.0.1:8585 GCLOUD_PROJECT=demo-onestop
// Production (Cloud Shell with GOOGLE_APPLICATION_CREDENTIALS): SEED_SHOWCASE_APPLY=yes is required.
// Existing partner rows are never touched; only documents whose id starts with off_show_/seed_rev_
// and that carry sample: true are replaced with --replace.
import { initializeApp, applicationDefault, deleteApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import {
  buildShowcaseOffers,
  buildShowcaseReviews,
  showcaseVerticals,
} from '../src/data/seedShowcase';
import { buildSeedCatalogVerticals } from '../src/data/seedCatalog';

/** Every vertical the offers need, without duplicates: showcase ones win over preview ones. */
export function requiredVerticals() {
  const map = new Map(showcaseVerticals.map((v) => [v.id, v]));
  for (const v of buildSeedCatalogVerticals()) if (!map.has(v.id)) map.set(v.id, v);
  return [...map.values()];
}

export class SeedError extends Error {}

type Ids = { verticals: Set<string>; offers: Set<string>; reviews: Set<string>; projects: { id: string; title: string }[] };

/** Pure planning step so tests can check the counts without a database. */
export function planShowcase(existing: Ids) {
  const verticals = requiredVerticals().filter((v) => !existing.verticals.has(v.id));
  const offers = buildShowcaseOffers().filter((o) => !existing.offers.has(o.id));
  const projects = existing.projects.slice(0, 12);
  const reviews = buildShowcaseReviews(
    buildShowcaseOffers().map((o) => ({ id: o.id, title: o.titleRu || o.title })),
    projects.map((p) => ({ id: p.id, title: p.title })),
  ).filter((r) => !existing.reviews.has(r.id));
  const perVertical = offers.reduce<Record<string, number>>((acc, o) => {
    acc[o.verticalId] = (acc[o.verticalId] || 0) + 1;
    return acc;
  }, {});
  return { verticals, offers, reviews, projects, perVertical };
}

function resolveProject(env: NodeJS.ProcessEnv, project: string) {
  const emulator = !!env.FIRESTORE_EMULATOR_HOST;
  if (emulator) {
    if (project !== 'demo-onestop') throw new SeedError('Emulator mode is limited to demo-onestop');
    return { emulator };
  }
  if (/^demo-/i.test(project)) throw new SeedError('Refusing to write to a demo project');
  return { emulator };
}

export async function runShowcaseSeed(db: FirebaseFirestore.Firestore, apply: boolean, replace: boolean): Promise<ReturnType<typeof planShowcase> & { written: { verticals: number; offers: number; reviews: number }; legacy: string[] }> {
  const [verticalsSnap, offersSnap, reviewsSnap, projectsSnap] = await Promise.all([
    db.collection('catalogVerticals').get(),
    db.collection('catalogOfferings').where('destinationId', '==', 'phuket').get(),
    db.collection('reviews').where('destinationId', '==', 'phuket').get(),
    db.collection('properties').where('destinationId', '==', 'phuket').where('approvalStatus', '==', 'approved').limit(50).get(),
  ]);
  // Existing sample documents remain candidates in replacement mode.
  // Recheck ownership inside the transaction before overwriting anything.
  const protectedIds = (docs: typeof verticalsSnap.docs) => new Set(
    docs.filter(doc => !replace || doc.get('sample') !== true).map(doc => doc.id),
  );
  const plan = planShowcase({
    verticals: protectedIds(verticalsSnap.docs),
    offers: protectedIds(offersSnap.docs),
    reviews: protectedIds(reviewsSnap.docs),
    projects: projectsSnap.docs.map((d) => {
      const data = d.data() as { title?: string; titleRu?: string };
      return { id: d.id, title: (data.titleRu || data.title || d.id).slice(0, 180) };
    }),
  });
  // Legacy rows from the old dev-only seeder use unresolvable image URLs and never render.
  const legacy = offersSnap.docs.filter((d) => /^(local:\/\/|https:\/\/catalog-preview\.invalid\/)/.test(String(d.get('image') || ''))).map((d) => d.id);

  console.log(`plan: verticals +${plan.verticals.length}, offers +${plan.offers.length} ${JSON.stringify(plan.perVertical)}`);
  console.log(`plan: property reviews for ${plan.projects.length} projects, reviews +${plan.reviews.length}`);
  if (legacy.length) console.log(`note: ${legacy.length} legacy seed offerings have unresolvable images (${legacy.slice(0, 5).join(', ')}…)`);
  if (!apply) {
    console.log('dry run: nothing written. Re-run with --apply.');
    const written = { verticals: 0, offers: 0, reviews: 0 };
    return { ...plan, written, legacy };
  }

  const stamp = FieldValue.serverTimestamp();
  const now = new Date();
  const write = async (docs: { id: string }[], collection: string, kind: 'catalog' | 'review') => {
    let written = 0;
    for (let start = 0; start < docs.length; start += 100) {
      const page = docs.slice(start, start + 100);
      const refs = page.map(doc => db.collection(collection).doc(doc.id));
      written += await db.runTransaction(async tx => {
        const snapshots = await tx.getAll(...refs);
        let count = 0;
        for (const [i, snapshot] of snapshots.entries()) {
          if (snapshot.exists && (!replace || snapshot.get('sample') !== true)) continue;
          const date = kind === 'catalog' ? stamp : now;
          tx.set(refs[i], {
            ...page[i],
            createdAt: snapshot.get('createdAt') ?? date,
            updatedAt: date,
          });
          count++;
        }
        return count;
      });
    }
    return written;
  };

  const verticals = await write(plan.verticals, 'catalogVerticals', 'catalog');
  const offers = await write(plan.offers, 'catalogOfferings', 'catalog');
  const reviews = await write(plan.reviews, 'reviews', 'review');
  console.log(`written: verticals ${verticals}, offers ${offers}, reviews ${reviews}`);
  return { ...plan, written: { verticals, offers, reviews }, legacy };
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const replace = args.includes('--replace');
  const env = process.env;
  const project = env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT || 'demo-onestop';
  const { emulator } = resolveProject(env, project);
  if (apply && !emulator && env.SEED_SHOWCASE_APPLY !== 'yes') {
    throw new SeedError('Refusing to write: set SEED_SHOWCASE_APPLY=yes after reviewing the plan');
  }
  const app = initializeApp(emulator
    ? { projectId: 'demo-onestop' }
    : { projectId: project, credential: applicationDefault() }, 'seed-showcase');
  try {
    await runShowcaseSeed(getFirestore(app), apply, replace);
  } finally {
    await deleteApp(app);
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main().catch((error) => {
    console.error(error instanceof SeedError ? error.message : 'Seed failed');
    process.exitCode = 1;
  });
}
