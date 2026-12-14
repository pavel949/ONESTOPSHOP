#!/usr/bin/env bash
# Keep emulator output for CI diagnostics, then discard the private temporary copy.
set -euo pipefail
umask 077
log=$(mktemp)
trap 'rm -f "$log"' EXIT
"$@" 2>&1 | tee "$log"
if grep -Eiq 'maximum of [0-9]+ expressions|too many (expressions|document access calls)|compiled executables must be smaller' "$log"; then
  echo 'Firestore rules exceeded a runtime or compile budget. A denied write alone does not verify its policy.' >&2
  exit 1
fi
