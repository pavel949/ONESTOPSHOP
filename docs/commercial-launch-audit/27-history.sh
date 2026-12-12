#!/usr/bin/env bash
# Invoke in ONESTOPSHOP root with firebase CLI, Java and Chromium on PATH.
set -euo pipefail
root=$PWD
D="$root/docs/commercial-launch-audit"
temp="$(mktemp -d)"
cp firestore.rules "$temp"
cd "$temp"
cat >firebase.json <<'JSON'
{"firestore":{"rules":"firestore.rules"},"emulators":{"firestore":{"host":"127.0.0.1","port":8282,"websocketPort":9294},"auth":{"host":"127.0.0.1","port":9292},"hub":{"host":"127.0.0.1","port":4499},"logging":{"host":"127.0.0.1","port":4599},"ui":{"enabled":false}}}
JSON
export HISTORY_ROOT="$root" VITE_CATALOG_PREVIEW=false
firebase emulators:exec --project demo-onestop-history --only auth,firestore 'cd "$HISTORY_ROOT" && node --import tsx docs/commercial-launch-audit/27-history.mts'
