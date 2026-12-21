#!/usr/bin/env node
// Copy defects (design-and-voice.md §9). Usage: node scripts/check-copy.mjs [--update]
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {runCli} from './designGuard.mjs';
const here = dirname(fileURLToPath(import.meta.url));
process.exit(runCli({root: join(here, '..', 'src'), baselineFile: join(here, 'design-baseline.json'), kind: 'copy'}));
