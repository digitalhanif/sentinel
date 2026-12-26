#!/usr/bin/env bash
set -euo pipefail
# Run only after migrations 001–011 are ready.
: "${SENTINEL_DISPOSABLE_DB:?Set to yes for the disposable staging database}"
: "${SENTINEL_ADMIN_PGSERVICE:?Set the staging admin PostgreSQL service}"
: "${PGSERVICE:?Set the staging runtime PostgreSQL service}"
[[ "$SENTINEL_DISPOSABLE_DB" == yes && "$SENTINEL_ADMIN_PGSERVICE" != "$PGSERVICE" ]]
: "${SENTINEL_STAGING_DATABASE:?Set the exact disposable staging database name}"
[[ "$SENTINEL_STAGING_DATABASE" =~ ^sentinel_usage_test_[a-z0-9_]+$ ]] ||
  { echo 'Use a dedicated sentinel_usage_test_* database' >&2; exit 2; }
[[ $# == 4 ]] || { echo 'Usage: bash run-usage-acceptance.sh TENANT APP REQUEST_A REQUEST_B' >&2; exit 2; }
uuid='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12} -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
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
db_name=$(psql -X -qAt -v ON_ERROR_STOP=1 -c 'SELECT current_database()')
[[ "$db_name" == "$SENTINEL_STAGING_DATABASE" ]] || exit 2
runtime_ok=$(psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT pg_has_role(current_user,'sentinel_usage_runtime','USAGE') AND NOT pg_has_role(current_user,'sentinel_usage_provisioner','MEMBER') AND NOT pg_has_role(current_user,'sentinel_usage_owner','MEMBER') AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=current_user AND (rolsuper OR rolbypassrls)) AND NOT has_table_privilege(current_user,'sentinel.usage_request','SELECT,INSERT,UPDATE,DELETE')")
[[ "$runtime_ok" == t ]] || { echo 'Runtime login must inherit only the restricted usage privileges' >&2; exit 2; }
PGSERVICE="$SENTINEL_ADMIN_PGSERVICE" psql -X -v ON_ERROR_STOP=1 -f "$script_dir/usage-acceptance.sql"
# The SQL check rolls back. The native fixture persists in this disposable database.
fixture_args=(-X -v ON_ERROR_STOP=1 -v tenant="$1" -v app="$2" -v first="$3" -v second="$4")
PGSERVICE="$SENTINEL_ADMIN_PGSERVICE" psql "${fixture_args[@]}" -v setup=1 \
  -f "$script_dir/usage-native-fixture.sql"
bash "$script_dir/usage-concurrency.sh" "$@"
PGSERVICE="$SENTINEL_ADMIN_PGSERVICE" psql "${fixture_args[@]}" \
  -f "$script_dir/usage-native-fixture.sql"

for id in "$@"; do [[ "$id" =~ $uuid ]] || exit 2; done
[[ "${3,,}" != "${4,,}" ]] || exit 2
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
