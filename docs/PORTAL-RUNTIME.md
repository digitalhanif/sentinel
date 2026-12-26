# Standalone Sentinel portal runtime

The HTTP listener in src/portal/server.ts accepts an absolute Unix socket path and three injected PostgreSQL pools. Run it behind the approved Caddy ingress with a socket directory restricted to the application and proxy identities. Remote database connections use the approved WireGuard and TLS configuration.

- Login pool inherits sentinel_portal_login for OIDC handoffs, issuance and local sign-out.
- Authentication pool inherits sentinel_portal_session_reader and executes the session lookup.
- Usage pool inherits sentinel_usage_portal and executes the customer summary query. Keep the pools separate and use login roles without table ownership or RLS bypass.
- The server derives actor and tenant from the authenticated host-only session cookie. The usage query rechecks billing-role membership. Pages and responses are private and non-cacheable.
- Routes: GET /customer/usage and GET /api/customer/usage.

## Local verification

A fresh local PGlite PostgreSQL instance applied migrations 001–015. Existing usage assertions passed. With explicit role switching, an active portal session resolved, an incremented revocation epoch denied the old session, an authorized tenant owner received the summary, and an unrelated subject received no rows.

## Runtime setup and acceptance

Build with npm run build after resolving and reviewing the declared packages in a clean checkout. Launch with npm run start:portal. SENTINEL_PORTAL_CONFIG points to a service-readable protected JSON file outside the checkout. Its structure follows PortalConfig in src/portal/bootstrap.ts. OIDC issuer and callback values are strings in the file. Use the exact registered HTTPS /auth/callback URL. Keep passwords, CA material and client secret out of repository and logs. Configure three non-superuser service logins and bind each only to its intended portal role. Keep the socket in a directory accessible only to Sentinel and the designated proxy.

The Authelia client requires a signed RS256 ID token, recent authentication, a matching nonce and browser state, and verified MFA evidence in amr or the configured exact acr. Confirm the deployed provider emits the required assurance claim and that discovery, token, and JWKS endpoints use the approved issuer origin. Enroll issuer and subject mappings through authorized operations before login. Schedule sentinel.prune_portal_logins using the dedicated cleanup role with an explicit bounded limit.

Local PGlite verification applied migrations 001–017 and passed existing quota assertions, authorized usage, callback binding, replay rejection, revocation and cleanup. The OIDC client was injected for that run. Package resolution and the compiled startup were not verified locally, and there was no live Authelia or native PostgreSQL/Caddy verification. Obtain deployment approval before provisioning service pools or staging infrastructure.

## Lifecycle update

Use migration 018 with this portal build. GET /auth/login and GET /auth/callback establish a one-hour session. Same-origin POST /auth/logout revokes the presented session and expires its cookie. Upstream Authelia and other sessions remain separate. The usage function repeats authentication and membership checks in its statement snapshot. Billing owners retain read-only visibility into expired plans. Effective active dates use the database clock and UTC month labels avoid driver timezone conversion. Startup checks three distinct database identities, restricted memberships and function availability before binding. Pool limits total twelve connections per process. Discovery is bounded to eight seconds. Shutdown drains HTTP before closing pools. Measure latency and pool saturation under representative concurrency before sizing replicas.

See [current gates and rollback](STAGING-ACCEPTANCE.md#administrator-checklist).
