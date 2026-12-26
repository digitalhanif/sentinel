# Batch 3 engineering case study

Base `ca420de28ba321278f9ea214d34ad990f27da5e480e7d00bce9fd60453d1351c` on dev/p0. The source matched the base before edits. The [founder report](BATCH-2.md#founder-verification-after-publication) records successful native PostgreSQL 17 and socket acceptance for Batch 2. Staging and production remain on HOLD.

| Change | Evidence and limits |
| --- | --- |
| a7e7ac6 | Recorded founder evidence. The disposable runner now sets LANG and LC_ALL to C, selects explicit locale and text search configuration, and uses an empty private 0600 regular pgpass file. TCP remains disabled. Confirm warnings in the same PostgreSQL 17 image. A missing locale utility in the image may still warn. |
| 4f6c468 | Added isolated package review and typed WebAuthn lifecycle contracts. Tests inject synthetic verification and memory storage. No credential registration endpoint or live SDK was enabled. |
| 2f1c2cc | Added structured, bounded job observation and an offline benchmark. Job tests simulate psql output, failure and malformed rows. |
| e6ca06f | Added SDK metadata fixture checks, device scope and key rotation tests, expiry during verification, verifier/store failure tests and the [operations runbook](OPERATIONS.md). |

## Actual local results

Node 22.24.0, npm 10.9.9. Full strict TypeScript build and npm test passed 47/47, zero failed or skipped, 1643.387826 ms for the test process. npm ls --all --offline passed. The pinned project dependencies and migration history remain unchanged. The separate socket-enabled portal test encountered listen EPERM. The disposable runner stopped with “Missing PostgreSQL binary: initdb”. Native verification remains open for Batch 3.

### Synthetic measurement

One run of node test/benchmark.mjs after compilation. Four asynchronous workers, 50 warm-ups per worker and 5,000 measured operations per workload. Latencies in milliseconds use nearest-rank percentiles. CPU is aggregate process user plus system time, RSS is end-of-workload process memory. Both workloads ran in one process. GC and runtime scheduling affect results.

| In-memory path | p50 ms | p95 ms | p99 ms | ops/s | CPU ms | RSS bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Handoff and injected assertion | 0.0957 | 0.5431 | 1.9628 | 20,834 | 530.634 | 69,967,872 |
| Usage request and JSON with synthetic pools | 0.3996 | 1.8874 | 5.4475 | 5,853 | 1,328.890 | 72,658,944 |

Reproduce with npm run benchmark. BENCH_WORKERS accepts 1–32 and BENCH_ITERATIONS accepts 100–100000. Repeat multiple times on a fixed runner. No real signature verification, browser, network or PostgreSQL work is measured. Establish native capacity separately with production-like synthetic data, realistic connection limits and isolated concurrency.

## Exact SDK review

- [FingerprintJS 5.3.0 release](https://github.com/fingerprintjs/fingerprintjs/releases/tag/v5.3.0) and [npm metadata](https://www.npmjs.com/package/%40fingerprintjs/fingerprintjs?activeTab=dependencies) identify an MIT browser package with zero direct runtime dependencies. The [browser API](https://github.com/fingerprintjs/fingerprintjs/blob/master/docs/api.md) describes the monitoring option. Use only a reviewed local bundle with monitoring disabled, explicit informed permission, a visible purpose and an accessible opt-out. Reject background initiation. The withdrawal signal stops later work and discards late results. Work already started inside the browser library may continue. Do not retain raw visitor IDs, component lists or browser payloads. Scope any necessary stored hint to tenant, application and subject via the existing server-side derivation. Set deletion and retention policy before activation. A hint alone grants no trust.
- [SimpleWebAuthn 14.2.1 release](https://github.com/MasterKale/SimpleWebAuthn/releases/tag/v14.2.1) and [server package metadata](https://www.npmjs.com/package/%40simplewebauthn/server?activeTab=dependencies) identify MIT and ten direct dependencies. They include @hexagon/base64, @levischuck/tiny-cbor, reflect-metadata, @peculiar/x509 and six @peculiar ASN.1 packages for Android, ECC, RSA, schema, X.509 and X.509 post-quantum structures. Review the resolved parser and certificate dependencies and their licenses. The [14.2.x server documentation](https://simplewebauthn.dev/docs/packages/server) specifies Node LTS 22.x or later. This runtime meets the major-version floor. Retain the required MIT notices with distributed copies and evaluate each transitive license separately.
- The actual offline review failed with ENOTCACHED at FingerprintJS. No dependency was installed. Published metadata does not verify the downloaded tarball, transitive graph, advisory status or concrete SDK compatibility. The test/sdk/check.ts probe is outside the runtime build. SDK activation remains blocked until isolated verification. Do not substitute ambient declarations or simulated assertions as production verification.

## Lifecycle boundary

The server supplies an approved RP ID, exact HTTPS origin and authenticated tenant, subject, session and action. The service creates a two-minute handoff. The store must enforce expiry and consume it atomically, distinguish ceremony types and recheck the session epoch at commit. A fresh registration approval or independently authorized recovery approval is consumed during issuance. Wrong scope, failed user verification, replay, invalid counters and storage errors deny the operation. Store only credential ID, public key, counter and necessary device/backup metadata. Never collect private keys or biometric data.

A production store must transactionally enforce RP-wide uniqueness, audit changes, prevent counter races, bind revocation approval to the credential, protect the last recovery route and invalidate affected sessions on retirement or recovery. A replacement credential requires fresh sign-in after recovery. Obtain independent identity proof through an approved accessible recovery flow, notify the account owner, rate limit attempts and expose uniform failure responses. Recovery approval cannot come from a browser flag or the lost credential alone. The fixture models these boundaries for tests only. A durable store, approved recovery policy, SDK verification, authenticator enrollment UI and operational integration remain open.

## Founder acceptance for this candidate

1. Verify the incremental bundle against the published base. In a clean detached worktree run npm ci --ignore-scripts, npm ls --all, npm test and SENTINEL_TEST_SOCKET=yes npm test. Require 47 passes in each run, no skips. Verify no migration or lockfile changes from the base.
2. On the isolated PostgreSQL 17 runner with Bash and GNU timeout, execute npm run test:postgres. Require the final PASS line, both job reports, restored ledger, stopped cluster, clean temporary directory and a review of any locale or pgpass diagnostics. Follow [scheduler acceptance](OPERATIONS.md#scheduler-runbook).
3. In a disposable, uncredentialed package review environment use SDK_REVIEW_CACHE=/absolute/review/cache npm run review:sdk with an approved prefilled cache. Alternatively, only on an authorized public-registry runner, use npm run review:sdk -- --public-registry. That mode sends only candidate dependency metadata to the npm registry for audit. The script creates and removes an isolated directory and does not update the application lock. Preserve the printed tree, lock hash, sizes, compatibility results and advisory report. Offline mode does not obtain a current advisory report. Review the exact lock and notices before a separate integration change. Require a synthetic authenticator exercise and browser consent, withdrawal and outbound-request checks before enabling either SDK.
4. Repeat the benchmarks, quantify browser bundle cost and server verification CPU and RSS with actual approved packages, and test durable lifecycle transactions under concurrent use. Complete the [operations acceptance steps](OPERATIONS.md) before requesting any separate staging authorization. No billing activation or deployment is included.
