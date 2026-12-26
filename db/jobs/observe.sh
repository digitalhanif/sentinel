#!/usr/bin/env bash
# Emit bounded structured output only. The scheduler records exit and timestamp.
set -euo pipefail
cd -- "$(dirname -- "$0")"
case ${1:-} in cleanup|recovery) job=$1 ;; *) exit 2 ;; esac
export SENTINEL_JOB_REPORT=yes
start=$SECONDS
report() {
  printf '{"job":"%s","status":"%s","durationSeconds":%d%s}\n' "$job" "$1" "$((SECONDS-start))" "${2:-}"
}
if ! row=$(timeout -k 5s 30s bash run.sh "$@" 2>/dev/null); then
  report failed
  exit 1
fi
if [[ ! $row =~ ^(0|[1-9][0-9]{0,2})\|(0|[1-9][0-9]{0,2})$ ]]; then
  report invalid
  exit 1
fi
a=${BASH_REMATCH[1]}
b=${BASH_REMATCH[2]}
state=ok
if [[ $job == cleanup ]]; then
  if (( a > 250 || b > 250 )); then report invalid; exit 1; fi
  if (( a == 250 || b == 250 )); then state=full; fi
  report "$state" ",\"handoffs\":$a,\"sessions\":$b"
else
  if (( a > 25 || b > a )); then report invalid; exit 1; fi
  if (( a != b )); then report mismatch; exit 1; fi
  if (( a == 25 )); then state=full; fi
  report "$state" ",\"reviewed\":$a,\"closed\":$b"
fi
