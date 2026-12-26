# Standalone Sentinel portal runtime

The HTTP listener in src/portal/server.ts accepts an absolute Unix socket path and two injected PostgreSQL pools. Run it behind the approved Caddy ingress with a socket directory restricted to the application and proxy identities. Remote database connections use the approved WireGuard and TLS configuration.

- Authentication pool inherits sentinel_portal_session_reader and executes the session lookup.
- Usage pool inherits sentinel_usage_portal and executes the customer summary query. Keep the pools separate and use login roles without table ownership or RLS bypass.
- The server derives actor and tenant from the authenticated host-only session cookie. The usage query rechecks billing-role membership. Pages and responses are private and non-cacheable.
- Routes: GET /customer/usage and GET /api/customer/usage.

## Local verification

A fresh local PGlite PostgreSQL instance applied migrations 001–015. Existing usage assertions passed. With explicit role switching, an active portal session resolved, an incremented revocation epoch denied the old session, an authorized tenant owner received the summary, and an unrelated subject received no rows.

## Deployment status

Source wiring is saved. The host must still supply the PostgreSQL pools and the Authelia callback's authenticated session writer, which must atomically bind the new session to the current subject epoch. No live identity provider login, native socket integration test or VPS deployment was performed in this batch. Native two-connection quota acceptance remains pending.
