#!/usr/bin/env bash
set -euo pipefail
cli=(npx -y firebase-tools@14)
if command -v firebase >/dev/null; then cli=(firebase); fi
# Each test suite gets a fresh emulator, especially the admin seed/purge fixtures.
for suite in bookings ops projects client admin; do
  project=demo-onestop
  services=firestore
  case "$suite" in
    bookings) project=demo-bookings51; services=firestore,auth ;;
    client) services=firestore,storage,auth ;;
  esac
  "${cli[@]}" emulators:exec --config firebase.acceptance.json --only "$services" --project "$project" "node --test tests/${suite}51.test.mjs"
done
