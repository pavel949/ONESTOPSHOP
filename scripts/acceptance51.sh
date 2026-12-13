#!/usr/bin/env bash
set -euo pipefail
cli=(npx -y firebase-tools@14)
if command -v firebase >/dev/null; then cli=(firebase); fi
# Each test suite gets a fresh emulator, especially the admin seed/purge fixtures.
for suite in bookings ops projects client admin catalog53 units53 ops53; do
  project=demo-onestop
  services=firestore
  file="tests/${suite}51.test.mjs"
  case "$suite" in
    catalog53) project=demo-catalog53; file=tests/catalog53.test.mjs ;;
    units53|ops53) file="tests/${suite}.test.mjs" ;;
    bookings) project=demo-bookings51; services=firestore,auth ;;
    ops) services=firestore,storage ;;
    client) services=firestore,storage,auth ;;
  esac
  "${cli[@]}" emulators:exec --config firebase.acceptance.json --only "$services" --project "$project" "node --import tsx --test $file"
done
