#!/usr/bin/env bash
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")/../.."
repo=$PWD
mode=--offline
case ${1:-} in
  '') ;;
  --public-registry) mode=--prefer-online ;;
  *) exit 2 ;;
esac
work=$(mktemp -d /tmp/sentinel-sdk.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/test/sdk" "$work/src/browser" "$work/src/core"
cp test/sdk/candidates.json "$work/package.json"
cp test/sdk/check.ts "$work/test/sdk/"
cp src/browser/device-fingerprint.ts "$work/src/browser/"
cp src/core/webauthn*.ts "$work/src/core/"
cache=${SDK_REVIEW_CACHE:-$work/cache}
[[ $cache == /* ]] || exit 2
cd "$work"
review_npm() {
  env -i PATH="$PATH" HOME="$work" npm --userconfig=/dev/null --globalconfig="$work/empty.npmrc" \
    --logs-dir="$work/logs" --cache="$cache" "$mode" --registry=https://registry.npmjs.org/ --ignore-scripts --no-fund --no-audit \
    --engine-strict --fetch-retries=0 "$@"
}
review_npm install --package-lock-only
node "$repo/test/sdk/inspect.mjs"
review_npm ci
review_npm ls --all
du -sk node_modules
"$repo/node_modules/.bin/tsc" --noEmit --strict --module NodeNext --target ES2022 \
  --typeRoots "$repo/node_modules/@types" --types node test/sdk/check.ts
if [[ $mode == --prefer-online ]]; then
  review_npm audit --audit --audit-level=low
fi
