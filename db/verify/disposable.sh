#!/usr/bin/env bash
set -euo pipefail
# No externally supplied connection target. Discard all inherited libpq settings.
if [[ ${1:-} != --clean ]]; then
  exec env -i PATH="$PATH" LANG=C LC_ALL=C bash "$0" --clean
fi
# Also clear libpq variables if invoked directly with the internal flag.
for name in ${!PG@}; do unset "$name"; done
cd -- "$(dirname -- "$0")"
if command -v pg_config >/dev/null; then PATH="$(pg_config --bindir):$PATH"; fi
for bin in initdb pg_ctl psql createdb pg_dump pg_restore; do
  command -v "$bin" >/dev/null || { echo "Missing PostgreSQL binary: $bin" >&2; exit 127; }
done
[[ $EUID != 0 ]] || { echo 'Run as an unprivileged user' >&2; exit 2; }
umask 077
root=$(mktemp -d /tmp/sentinel-pg.XXXXXXXX)
export HOME=$root PGPASSFILE="$root/pgpass" PGSERVICEFILE="$root/services"
: > "$PGPASSFILE"
chmod 600 "$PGPASSFILE"
cleanup() {
  if [[ -f $root/data/postmaster.pid ]]; then
    pg_ctl -D "$root/data" -m fast -w stop || return 1
  fi
  rm -rf -- "$root"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
initdb -D "$root/data" --locale=C --text-search-config=english -E UTF8 -U fixture_admin --auth-local=trust --auth-host=reject >/dev/null
pg_ctl -D "$root/data" -l "$root/log" -o "-c listen_addresses='' -p 5432 -k $root -c unix_socket_permissions=0700" -w start
db=sentinel_usage_test_batch2
admin=(-h "$root" -U fixture_admin)
createdb "${admin[@]}" "$db"
sql=(psql -X -w -v ON_ERROR_STOP=1 "${admin[@]}" -d "$db")
for num in {001..019}; do
  files=(../migrations/"$num"-*.sql)
  [[ ${#files[@]} == 1 && -f ${files[0]} ]]
  "${sql[@]}" -f "${files[0]}"
done
for suite in portal-login-regression portal-lifecycle receipt-recovery; do
  "${sql[@]}" -f "$suite.sql"
done
"${sql[@]}" <<'SQL'
CREATE ROLE fixture_runtime LOGIN IN ROLE sentinel_usage_runtime;
CREATE ROLE fixture_cleanup LOGIN IN ROLE sentinel_portal_login_cleanup;
CREATE ROLE fixture_recovery LOGIN IN ROLE sentinel_usage_reconciler;
SQL
for role in admin runtime cleanup recovery; do
  printf '[sentinel_%s]\nhost=%s\nport=5432\ndbname=%s\nuser=fixture_%s\n' "$role" "$root" "$db" "$role" >> "$PGSERVICEFILE"
done
# Two independent login transactions attempt the same one-time handoff.
"${sql[@]}" <<'SQL'
CREATE ROLE fixture_login LOGIN IN ROLE sentinel_portal_login;
INSERT INTO sentinel.portal_login_transaction VALUES
 (repeat('x',43),repeat('n',43),repeat('v',43),repeat('a',64),now()+interval '1 minute');
SQL
consume() {
  psql -X -w -qAt -v ON_ERROR_STOP=1 -h "$root" -U fixture_login -d "$db" <<'SQL'
WITH claimed AS (DELETE FROM sentinel.portal_login_transaction
 WHERE state=repeat('x',43) AND browser_binding=repeat('a',64) AND expires_at>statement_timestamp()
 RETURNING 1) SELECT count(*) FROM claimed;
SQL
}
consume >"$root/one" & first=$!
consume >"$root/two" & second=$!
wait "$first"
wait "$second"
case "$(<"$root/one")$(<"$root/two")" in
  01|10) echo 'PASS single callback consumption' ;;
  *) exit 1 ;;
esac
export SENTINEL_DISPOSABLE_DB=yes SENTINEL_STAGING_DATABASE=$db
export SENTINEL_ADMIN_PGSERVICE=sentinel_admin PGSERVICE=sentinel_runtime
ids=(00000000-0000-4000-8000-00000000030{1..4})
bash run-usage-acceptance.sh "${ids[@]}"
bash ../jobs/observe.sh cleanup
bash ../jobs/observe.sh recovery "${ids[0]}" "${ids[1]}"
unset PGSERVICE
pg_dump "${admin[@]}" -Fc -f "$root/fixture.dump" "$db"
createdb "${admin[@]}" restored
pg_restore "${admin[@]}" --exit-on-error --single-transaction -d restored "$root/fixture.dump"
psql -X -w -v ON_ERROR_STOP=1 "${admin[@]}" -d restored -v tenant="${ids[0]}" -v app="${ids[1]}" \
  -v first="${ids[2]}" -v second="${ids[3]}" -f usage-native-fixture.sql
echo 'PASS migrations 001–019, fixtures, concurrency, jobs and restored ledger'
