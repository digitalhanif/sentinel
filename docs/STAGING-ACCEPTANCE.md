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
