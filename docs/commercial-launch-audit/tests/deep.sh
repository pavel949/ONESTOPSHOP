#!/usr/bin/env bash
# Run from repository root inside firebase emulators:exec on a fresh demo project.
set -eu
test "${FIRESTORE_EMULATOR_HOST:-}" = 127.0.0.1:8080
test "${FIREBASE_AUTH_EMULATOR_HOST:-}" = 127.0.0.1:9099
export DEEP_OUTPUT="$(mktemp -d)"
export VITE_CATALOG_PREVIEW=false
echo "Output $DEEP_OUTPUT"
for mode in seed admin supplier metrics markets journey partner follow crm volume extra control backoffice dates screens; do
  node --import tsx docs/commercial-launch-audit/tests/deep.mts "$mode"
done
node --input-type=module <<'JS'
import fs from 'node:fs'
const path=process.env.DEEP_OUTPUT
const results=fs.readdirSync(path).filter(f=>f.endsWith('.json')).flatMap(f=>JSON.parse(fs.readFileSync(path+'/'+f)))
console.log({comparisons:results.length,mismatches:results.filter(x=>!x.pass).length})
if(results.length<154||results.some(x=>!x.pass))process.exitCode=1
JS
