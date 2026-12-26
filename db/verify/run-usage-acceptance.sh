#!/usr/bin/env bash
set -euo pipefail
# Run only after migrations 001–011 are ready.
: "${SENTINEL_DISPOSABLE_DB:?Set to yes for the disposable staging database}"
: "${SENTINEL_ADMIN_PGSERVICE:?Set the staging admin PostgreSQL service}"
: "${PGSERVICE:?Set the staging runtime PostgreSQL service}"
[[ "$SENTINEL_DISPOSABLE_DB" == yes && "$SENTINEL_ADMIN_PGSERVICE" != "$PGSERVICE" ]]
[[ $# == 4 ]] || { echo 'Usage: bash run-usage-acceptance.sh TENANT APP REQUEST_A REQUEST_B' >&2; exit 2; }
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
export PGCONNECT_TIMEOUT=5
export PGOPTIONS='-c statement_timeout=30000'
probe() {
  PGSERVICE="$1" psql -X -qAt -v ON_ERROR_STOP=1 \
    -c 'SELECT inet_server_addr(),inet_server_port(),current_database(),pg_postmaster_start_time()'
}
admin_target=$(probe "$SENTINEL_ADMIN_PGSERVICE")
runtime_target=$(probe "$PGSERVICE")
[[ -n "$admin_target" && "$admin_target" == "$runtime_target" ]] ||
  { echo 'Admin and runtime services must reach the same staging database endpoint' >&2; exit 1; }
PGSERVICE="$SENTINEL_ADMIN_PGSERVICE" psql -X -v ON_ERROR_STOP=1 -f "$script_dir/usage-acceptance.sql"
# The SQL check rolls back. The native fixture persists in this disposable database.
[[ "${3,,}" != "${4,,}" ]] || exit 2
fixture_args=(-X -v ON_ERROR_STOP=1 -v tenant="$1" -v app="$2" -v first="$3" -v second="$4")
PGSERVICE="$SENTINEL_ADMIN_PGSERVICE" psql "${fixture_args[@]}" -v setup=1 \
  -f "$script_dir/usage-native-fixture.sql"
bash "$script_dir/usage-concurrency.sh" "$@"
PGSERVICE="$SENTINEL_ADMIN_PGSERVICE" psql "${fixture_args[@]}" \
  -f "$script_dir/usage-native-fixture.sql"
