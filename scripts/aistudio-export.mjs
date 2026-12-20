// Publishes the runnable application, and nothing else, to a dedicated branch for Google AI Studio.
//
// GitHub main stays the system of record (tests, audit evidence, docs, full history).
// AI Studio imports at most 1,000 files and enforces a size cap, so it receives a snapshot of
// runtime source only. Media is served from MEDIA_ORIGIN (see scripts/media-sync.sh).
//
//   node scripts/aistudio-export.mjs --media-origin https://storage.googleapis.com/<bucket> [--push]
//
// If AI Studio can only import a repository's default branch, push the snapshot to the main branch of
// a separate, runtime-only repository instead:
//   git remote add aistudio https://github.com/<owner>/<app>-aistudio.git
//   node scripts/aistudio-export.mjs --media-origin ... --push --remote aistudio --remote-branch main
//
// The snapshot commit is parented on the previous snapshot, so AI Studio pulls fast-forward and
// blobs are shared with main: the branch adds almost nothing to the repository.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { sourceId } from './release.mjs';
import { MEDIA_PREFIXES, parseMediaOrigin } from './mediaOrigin.ts';

export const LIMITS = { files: 900, bytes: 40 * 1024 * 1024 }; // headroom under 1,000 files / 250 MB

const ROOT_FILES = new Set(['index.html', 'server.ts', 'vite.config.ts', 'tsconfig.json', 'package.json',
  'package-lock.json', 'bun.lock', 'metadata.json', 'firebase-applet-config.json', 'firebase.json', 'firebase.target.json',
  'firestore.rules', 'firestore.indexes.json', 'storage.rules', '.env.example', '.gitignore', 'eslint.config.mjs']);
const SCRIPT_FILES = new Set(['build.mjs', 'release.mjs', 'localizeJsx.ts', 'mediaOrigin.ts', 'container-start.mjs']);
const MEDIA = new RegExp(`^public/(${MEDIA_PREFIXES.join('|')})/`);

export function selectRuntime(files, { localMedia = false } = {}) {
  return files.filter(file => {
    if (!file.includes('/')) return ROOT_FILES.has(file);
    if (file.startsWith('scripts/')) return SCRIPT_FILES.has(file.slice('scripts/'.length));
    if (file.startsWith('src/') || file.startsWith('server/')) return true;
    if (file.startsWith('public/')) return localMedia || !MEDIA.test(file);
    return false;
  });
}

const git = (args, opts = {}) => execFileSync('git', args, { encoding: 'utf8', ...opts }).trim();

function main() {
  const { values } = parseArgs({ options: {
    'media-origin': { type: 'string' }, 'local-media': { type: 'boolean' },
    branch: { type: 'string', default: 'aistudio' }, push: { type: 'boolean' },
    remote: { type: 'string', default: 'origin' }, 'remote-branch': { type: 'string' },
  } });
  const origin = parseMediaOrigin(values['media-origin'] ?? process.env.MEDIA_ORIGIN);
  if (!origin && !values['local-media']) throw Error('Pass --media-origin <https URL> (or --local-media)');
  if (git(['status', '--porcelain', '--untracked-files=no'])) throw Error('Commit or stash changes first: the snapshot is built from HEAD');

  const files = selectRuntime(git(['ls-files']).split('\n'), { localMedia: values['local-media'] });
  const bytes = files.reduce((n, f) => n + statSync(f).size, 0);
  const total = files.length + (origin ? 1 : 0);
  console.log(`Snapshot: ${total} files, ${(bytes / 1048576).toFixed(1)} MB`);
  if (total > LIMITS.files || bytes > LIMITS.bytes)
    throw Error(`Snapshot exceeds budget (${LIMITS.files} files, ${LIMITS.bytes / 1048576} MB)`);

  const out = mkdtempSync(join(tmpdir(), 'aistudio-'));
  const scratch = mkdtempSync(join(tmpdir(), 'aistudio-index-'));
  try {
    for (const f of files) { mkdirSync(dirname(join(out, f)), { recursive: true }); cpSync(f, join(out, f)); }
    if (origin) writeFileSync(join(out, 'media.json'), JSON.stringify({ origin }, null, 2) + '\n');
    const id = sourceId(out);
    if (id !== sourceId()) throw Error('Snapshot source id differs from HEAD: a runtime file is missing');

    const index = join(scratch, 'index');
    const env = { ...process.env, GIT_INDEX_FILE: index };
    git(['--work-tree', out, 'add', '-A', '--', '.'], { env });
    const tree = git(['write-tree'], { env });
    const ref = `refs/heads/${values.branch}`;
    let parent = '';
    try { parent = git(['rev-parse', '--verify', '-q', ref]); } catch {}
    if (parent && git(['rev-parse', parent + '^{tree}']) === tree) console.log('Unchanged:', values.branch);
    else {
      const head = git(['rev-parse', '--short', 'HEAD']);
      const commit = git(['commit-tree', tree, ...(parent ? ['-p', parent] : []),
        '-m', `AI Studio snapshot of ${head}\n\nRelease source ${id}\nMedia ${origin ?? 'local'}`]);
      git(['update-ref', ref, commit]);
      console.log(`${values.branch} -> ${commit.slice(0, 12)} (source ${id.slice(0, 12)})`);
    }
    if (values.push) execFileSync('git', ['push', values.remote,
      `${ref}:refs/heads/${values['remote-branch'] ?? values.branch}`], { stdio: 'inherit' });
  } finally {
    rmSync(out, { recursive: true, force: true });
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1]?.endsWith('aistudio-export.mjs')) main();
