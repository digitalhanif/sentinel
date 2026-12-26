#!/usr/bin/env bash
set -euo pipefail
# Use a dedicated disposable database and freshly provisioned fixture with
# exactly one unit available. PGSERVICE must use sentinel_usage_runtime.
: "${PGSERVICE:?Set the disposable staging PostgreSQL service}"
: "${SENTINEL_DISPOSABLE_DB:?Set to yes for the disposable instance}"
[[ "$SENTINEL_DISPOSABLE_DB" == yes ]]
[[ $# == 4 ]] || { echo 'Usage: bash usage-concurrency.sh TENANT APP REQUEST_A REQUEST_B' >&2; exit 2; }
uuid='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
for id in "$@"; do [[ "$id" =~ $uuid ]] || exit 2; done
[[ "${3,,}" != "${4,,}" ]] || exit 2
export PGCONNECT_TIMEOUT=5
export PGOPTIONS='-c statement_timeout=10000'
tmp=$(mktemp -d)
trap 'rm -f "$tmp/first" "$tmp/second"; rmdir "$tmp"' EXIT
reserve() {
  psql -X -qAt -v ON_ERROR_STOP=1 -v tenant="$1" -v app="$2" -v request="$3" <<'SQL'
SELECT sentinel.reserve_usage(:'tenant'::uuid, :'app'::uuid, :'request'::uuid, 1);
SQL
}
finish() {
  psql -X -qAt -v ON_ERROR_STOP=1 -v tenant="$1" -v app="$2" -v request="$3" <<'SQL'
SELECT sentinel.finish_usage(:'tenant'::uuid, :'app'::uuid, :'request'::uuid, true);
SQL
}
reserve "$1" "$2" "$3" >"$tmp/first" &
first_pid=$!
reserve "$1" "$2" "$4" >"$tmp/second" &
second_pid=$!
failed=0
wait "$first_pid" || failed=1
wait "$second_pid" || failed=1
[[ $failed == 0 ]] || exit 1
first=$(<"$tmp/first")
second=$(<"$tmp/second")
case "$first:$second" in
  reserved:quota_unavailable) winner=$3 ;;
  quota_unavailable:reserved) winner=$4 ;;
  *) echo 'FAIL: expected exactly one reservation and one quota rejection' >&2; exit 1 ;;
esac
[[ $(reserve "$1" "$2" "$winner") == existing_reserved ]]
[[ $(finish "$1" "$2" "$winner") == settled ]]
[[ $(finish "$1" "$2" "$winner") == existing_settled ]]
echo 'PASS: concurrent quota, reservation replay and settlement replay'
