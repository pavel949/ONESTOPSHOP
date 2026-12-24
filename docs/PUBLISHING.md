# Publishing to Google AI Studio

Owner checklist in Russian (setup, each release, health checks, rollback): [DEPLOY-AI-STUDIO.ru.md](DEPLOY-AI-STUDIO.ru.md).

## Why the repository cannot be imported as is

| Measure (main, 2026-12-20) | Value | AI Studio |
|---|---|---|
| Tracked files | 2,372 | Import stops at 1,000 files, silently |
| Working tree | 135 MB | — |
| Working tree + git history | ≈255 MB | Above the 250 MB cap |
| `public/bang` photos and video (615 files) | 80 MB | Not code; belongs on a media origin |
| `docs/` evidence screenshots (665 files) | 34 MB | Not needed at runtime |
| `tests/` (349 files) | 2.8 MB | Not needed at runtime |

## Architecture

- **GitHub `main`** stays the system of record: tests, audit evidence, docs, full history. CI runs there.
- **Media origin**: `public/bang` is published to a dedicated public Cloud Storage bucket
  (`npm run media:sync`). Source keeps root-relative paths such as `/bang/homes/x.webp`. A build with
  `MEDIA_ORIGIN` set rewrites those literals to the origin (`scripts/mediaOrigin.ts`), leaves the media
  out of `dist/` (109 MB → 25 MB), and the server answers any leftover relative request (paths stored in
  Firestore, emails, crawler caches) with a cacheable 301. Without `MEDIA_ORIGIN` nothing changes.
- **`aistudio` branch**: a runtime-only snapshot (≈690 files, ≈15 MB) generated from `HEAD` by
  `npm run aistudio:export`. It carries `media.json` with the origin, so the AI Studio build needs no
  extra variable. Each snapshot is a child of the previous one, so AI Studio pulls fast-forward. The
  export refuses to run with uncommitted changes, above 900 files or 40 MB, or when the snapshot's release
  source id differs from `HEAD`'s, which means a runtime file was left out.

## Release steps

```bash
# 1. Once per bucket and again whenever photos change (needs gcloud auth on the GCP project)
MEDIA_BUCKET=<project>-media PROJECT=<gcp-project> npm run media:sync
curl -sI https://storage.googleapis.com/<project>-media/bang/layantara/hero.jpg | head -1   # expect 200

# 2. Automatic: .github/workflows/aistudio.yml runs this after CI passes on main. By hand, from a clean main checkout:
npm run aistudio:export -- --push

# 3. In AI Studio, import or pull the branch `aistudio` of this repository, then deploy.
```

Edits made inside AI Studio land on `aistudio`. Cherry-pick those commits onto a branch from `main` and open a
pull request. Never merge `aistudio` into `main`: the snapshot has no docs or tests, so the merge would delete
them. Until `main` has the edits, the export stops and leaves the branch alone.

## Rules

- AI Studio refuses to publish an app over 250 MB; assume `node_modules` counts. `dependencies` holds only what
  the running server loads from disk; browser and build packages go in `devDependencies`, and
  `scripts/build.mjs` bundles any of them the server imports. CI fails above 150 MB of runtime packages.
- Add a new photo directory under `public/bang/`; it is picked up by both sync and rewrite.
  A new top-level media directory needs its name in `MEDIA_PREFIXES`.
- To change a photo everywhere at once, give it a new filename. Objects are cached for a day.
- Never point `MEDIA_ORIGIN` at the Firebase Storage bucket: it holds private uploads.
- Internal planning documents never go under `public/`: everything there is downloadable.
