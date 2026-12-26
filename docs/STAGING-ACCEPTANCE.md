# Sentinel staging acceptance

Status: HOLD. Reported deployed baseline: 27616cb3422d398a60b388022a5ee1f37a99137b032d62642282f370760103bb. Current deployed SHA could not be independently read.

## Reused evidence

The staging handoff reports a successful baseline build, corrected native migrations, TLS 1.3 with scoped logins, native quota concurrency and settlement, Caddy proxying, Authelia discovery, four Firefox HTTPS checks and unauthenticated route rejection. Full password and TOTP sign-in remained outstanding.

## This run

- Fixed the malformed migration 016 digest constraint in the repository. The staging correction file was outside the FCC connector's permitted workspace, so equivalence with that copy remains unverified.
- Added db/verify/portal-login-regression.sql. PGlite passed the 64-character digest acceptance and overlength rejection under the login role. The existing fixture passed mock OIDC flow, replay rejection, usage access, epoch revocation and expiry-only handoff cleanup.
- Staging hostname resolved privately from the workstation but the TCP 443 probe failed. FCC workspace access to the staging correction returned PATH_DENIED. This does not demonstrate public denial or isolation from unrelated peers.

## Remaining staging execution

1. Run the existing Playwright 1.58.2 container under its approved non-root profile. Confirm sandboxing, minimal mounts, private network and protected credential injection. Suppress authentication traces, screenshots and video. Verify real password and TOTP sign-in, callback, usage page/API and then controlled expiration, suspension, membership and epoch revocation using staging fixtures. Confirm tenant isolation with a second authorized fixture.
2. Compare migration 016 with the deployed correction. Verify scheduled cleanup, persistent addressing and startup ordering. Rehearse staging-only restart and recovery. Pin the previous image and configuration, preserve database backups separately, and verify health after rollback.
3. Collect positive authorized peer evidence and independent negative IPv4/IPv6 and unrelated-peer evidence. Compare existing service health before and after. Record deployed SHA and close the launch gate only with actual evidence.

[Playwright container security guidance](https://playwright.dev/docs/docker)

## Continuation from cf80ee9 — HOLD

This entry supersedes the earlier repository status. The protected deployment remains unverified. Local evidence comes from npm test (19 synthetic tests), bash syntax checks, a browser harness contract double and a compiled startup failure check. Neither the historical embedded result nor this run proves that the current SQL executes. No psql or native server was available. The sandbox denied a temporary Unix socket bind with EPERM. The listener test therefore injects request events by default. No provider, browser, protected endpoint or system service was contacted.

The approved baseline and threat model remain in PRODUCT-SCOPE.md and THREAT-MODEL.md. The VPS report records earlier observations. The login acceptance report predates the maintained Authelia adapter and compiled launcher. The adapter now exists, while live assurance, enrollment and independent verification remain open. S01 has an offline provider adapter and injected ingress classifier tests. Public-IP classification, distributed admission and provider contract approval are external dependencies. The portal build includes the accounting, receipt and IP adapters. Compiling every source also needs @fingerprintjs/fingerprintjs and @simplewebauthn/server, absent from the manifest. Wider device, network, audit and realtime modules remain outside this acceptance boundary. Production, paid dispatch and Digital Hanif integration stay closed.

### Administrator checklist

1. Confirm the protected checkout, running artifact and configuration versions. Compare migration 016 with SHA-256 fb051679ae3118e8745d0e7b3ccd6b35a3b426c88b1c27057bd434792ae1b5eb and inspect the applied validated constraint and migration ledger. Never replay 016 on an existing database. It may have committed before the previous trailing error.
2. On an independently authorized, empty disposable PostgreSQL cluster apply 001–019 in order with psql -X -v ON_ERROR_STOP=1. Use a fixture principal capable of seeding forced-RLS tables. Run db/verify/{portal-login-regression,portal-lifecycle,usage-acceptance,receipt-recovery}.sql individually. Run run-usage-acceptance.sh with the separate services, disposable database flags and four fresh UUIDs. Verify counter replay, contention, cleanup limits and plans under load. Destroy only the disposable fixtures under approved controls.
3. Before any separately approved staging rollout, verify off-host backup restoration, pin prior runtime, configuration and grants, and baseline unrelated services. Drain portal traffic before 018 because it removes the old summary grant. Review migration locks, TLS, scoped identities, stable addressing, readiness ordering, enablement, restart limits, restricted socket ownership, Caddy origin forwarding and query redaction. Confirm discovery, RS256, registered callback, MFA claims and authorized fixture enrollment. Check SENTINEL_TEST_SOCKET=yes npm test in a permitted isolated workspace. Verify unauthenticated API 401 and full sign-in before resuming traffic.
4. Schedule db/verify/cleanup.sql through the isolated cleanup login. Monitor deleted counts, backlog, timeouts and last success. Schedule recover-usage.sql with trusted tenant and app variables only after receipt verification is operational. Monitor held reservations and reviewed versus closed counts. Verify no portal identity inherits either job role.
5. In the approved non-root Playwright 1.58.2 profile confirm sandbox, private networking, minimal mounts, protected injection and disabled tracing, screenshots, debug logs and video. Import acceptPortal from test/staging-browser.mjs. Supply browser, approved HTTPS origin, two fixtures with distinct expected API objects and signIn(page) completing password and TOTP only at the verified issuer. Supply withChange(fixture,change,verify) under separate disposable mutation authorization. Apply each change to the fresh fixture, await verify(), restore in finally and propagate errors. Remove all fixture sessions and close the browser even on failure. Retain sanitized outcomes only.
6. Obtain independent authorized-peer success, unrelated-peer denial and external IPv4 and IPv6 denial evidence. Verify unrelated service health before and after the approved portal-only restart and recovery rehearsal. On failure drain requests and stop new jobs. Return to the pinned build and config only with compatible grants. A pre-018 build requires separately reviewed restoration of EXECUTE on sentinel.customer_usage(uuid,uuid) to sentinel_usage_portal, which weakens session binding. Keep traffic closed if that exception is unacceptable. Preserve ledger and revocations, avoid destructive down migrations, recheck health and revoke the compatibility grant on forward recovery. Record deployment SHA and independent results before changing HOLD.

## Batch 2 update

The [Batch 2 checkpoint](BATCH-2.md) supersedes the earlier compilation and test counts. All src modules compile with strict checking. The two optional SDKs remain uninstalled. Use the disposable runner before requesting native acceptance. The administrator checklist above remains open.

## Batch 3 baseline

[Founder verification of Batch 2](BATCH-2.md#founder-verification-after-publication) closes the disposable PostgreSQL 17 and local socket gates for ca420de. Re-run both for the new candidate. Live staging and production remain on HOLD.

See the [Batch 3 engineering case study](BATCH-3.md) for updated evidence, dependency gates and founder checks.
