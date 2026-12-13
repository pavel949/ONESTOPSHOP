#!/usr/bin/env bash
# Isolated demo project only. Source export and two independent imports.
set -euo pipefail
umask 077
root="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="$root/node_modules/.bin:$PATH" CI=true FIREBASE_CLI_DISABLE_USAGE=true
export FIREBASE_EMULATORS_PATH="${FIREBASE_EMULATORS_PATH:-$HOME/.cache/firebase/emulators}"
command -v firebase >/dev/null
command -v java >/dev/null
# Refuse to run without the local cache; never provision a cloud project.
compgen -G "$FIREBASE_EMULATORS_PATH/cloud-firestore-emulator-*.jar" >/dev/null || {
  echo "Missing cached Firestore emulator" >&2
  exit 1
}
export DRILL_SCRIPT="$root/scripts/firestore-restore-fixtures.mjs"
work="$(mktemp -d /tmp/onestop-drill.XXXXXXXX)"
trap 'rm -rf -- "$work"' EXIT
cd "$work"
export TMPDIR="$work"
unset GOOGLE_APPLICATION_CREDENTIALS FIREBASE_SERVICE_ACCOUNT_JSON FIREBASE_TOKEN FIREBASE_CONFIG FIRESTORE_EMULATOR_HOST
cp "$root/firestore.rules" "$root/storage.rules" .
run() {
  local stage="$1" port="$2"
  shift 2
  export DRILL_STAGE="$stage" DRILL_PORT="$port"
  cat >firebase.json <<JSON
{"storage":{"rules":"storage.rules"},"firestore":{"rules":"firestore.rules"},"emulators":{
"ui":{"enabled":false},
"storage":{"host":"127.0.0.1","port":$((port+4))},
"hub":{"host":"127.0.0.1","port":$((port+1))},
"logging":{"host":"127.0.0.1","port":$((port+2))},
"firestore":{"host":"127.0.0.1","port":$port,"websocketPort":$((port+3))}
}}
JSON
  local start=$SECONDS
  firebase emulators:exec --only firestore,storage --project demo-onestop "$@" 'node "$DRILL_SCRIPT"'
  echo "$stage wall time including CLI startup and shutdown: $((SECONDS-start)) s"
}
run seed 18740 --export-on-exit "$work/snapshot"
test -s snapshot/firebase-export-metadata.json
test -s snapshot/firestore_export/firestore_export.overall_export_metadata
run restore 18750 --import "$work/snapshot"
run repeat 18760 --import "$work/snapshot"
echo 'PASS: isolated Firestore and Storage backup and repeat recovery'
