#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")"
uuid='^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
case ${1:-} in
  cleanup)
    [[ $# == 1 ]] || exit 2
    service=sentinel_cleanup
    args=(-f ../verify/cleanup.sql)
    ;;
  recovery)
    [[ $# == 3 && $2 =~ $uuid && $3 =~ $uuid ]] || exit 2
    service=sentinel_recovery
    args=(-v "tenant=$2" -v "app=$3" -f ../verify/recover-usage.sql)
    ;;
  *) exit 2 ;;
esac
: "${PGSERVICEFILE:?Require explicit service file}"
[[ $PGSERVICEFILE == /* && -r $PGSERVICEFILE ]] || exit 2
export PGSERVICE=$service PGCONNECT_TIMEOUT=5
if [[ ${SENTINEL_JOB_REPORT:-} == yes ]]; then args+=(-qAt); fi
exec psql -X -w -v ON_ERROR_STOP=1 "${args[@]}"
