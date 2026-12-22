# Sentinel product scope

**Status:** Product scope and requirements  
**Owner:** Digital Hanif  
**Repository:** `digitalhanif/sentinel`  
**Runtime, pricing and production integrations:** Not yet specified or verified

Sentinel is a commercial, paid security service managed centrally through Digital Hanif Super Admin. Customers can purchase Sentinel from the Digital Hanif user dashboard, then manage their subscription, protected applications, security preferences and account events there. The same Sentinel security capability is intended to protect the Digital Hanif user dashboard and its account flows. Product billing, subscription terms, exact plan features and rollout dates require separate approval.

## Product responsibilities

Sentinel provides policy and risk decisions for account access and security events. It supports:

- Automated abuse controls for brute-force attempts, credential stuffing and suspicious login patterns.
- Cloudflare Turnstile on applicable public-facing browser flows, with server-side verification before the protected action is accepted.
- Privacy-conscious device and browser signals to identify unusual changes and abuse patterns.
- IP and session event history for security review, with documented purpose, access, retention and deletion rules.
- VPN, proxy and hosting-network risk signals. An authorized policy can allow, deny or require an additional challenge.
- Session and account risk checks at registration, login and other approved account-security transitions.
- Security event timelines, review actions and clear user-facing outcomes.
- Tenant-scoped policies and service status for each protected application.

A browser fingerprint or IP address is a risk signal. It is not, on its own, proof of identity or grounds for silently bypassing authentication. Policy outcomes must be explainable at an appropriate level and leave an auditable event.

## Management surfaces

### Digital Hanif Super Admin

The central Super Admin is the product owner’s privileged management surface. It governs:

- Sentinel product availability, plan catalogue, entitlements and service lifecycle.
- Customer organisations, protected applications and tenant isolation.
- Platform-wide security policy baselines and permitted tenant overrides.
- Provider/service health, event pipeline health, abuse controls and operational incidents.
- Support access, time limits, reason capture and audit review.
- Configuration versions, staged rollout, rollback and emergency disablement.

Privileged actions require role-based access, least privilege, step-up authentication, scoped sessions and immutable audit events. Super Admin access does not imply unrestricted viewing of customer content or personal data.

### Customer dashboard

After purchase and entitlement activation, a customer can:

- View Sentinel subscription and protected-application status.
- Enrol or remove eligible applications through an authenticated setup flow.
- Configure permitted security preferences, including VPN/proxy allow, block or challenge policy where supported by the plan and application.
- Review relevant login and security events for their own tenant.
- Manage alerts, trusted-device preferences and account recovery settings where those capabilities are released.
- View current plan limits and request a plan change through the real billing flow.

Unpurchased or inactive Sentinel services do not appear as enabled products. An entitlement is checked server-side on every protected operation. The client cannot grant its own service access.

## Digital Hanif account protection

Sentinel is intended to provide a shared security decision service to Digital Hanif account entry points, including registration, login, session-risk checks and protected account changes. The application remains responsible for authenticating users, verifying identity-provider assertions, enforcing authorization, protecting sessions and denying access when required security checks cannot be verified.

Sentinel must not become a single point of silent bypass. Define explicit outcomes for unavailable checks: fail closed for high-risk or required checks, and use only a documented, narrowly scoped fallback for lower-risk checks. Never trust a browser-supplied “verified” result.

## Technology baseline and integration boundaries

This section derives from the approved DigitalHanif.com Dashboard V1 architecture and the existing FCC service inventory. It records the reusable baseline and distinguishes it from choices that still need an implementation decision. It does not claim that Sentinel is deployed.

| Area | Technology or contract | Status |
| --- | --- | --- |
| Customer and Super Admin interfaces | Next.js App Router, React, TypeScript and Node.js, aligned with the DigitalHanif.com application | Existing Dashboard V1 stack; Sentinel-specific screens and runtime wiring pending |
| Identity | Central Digital Hanif identity boundary, with standards-based OIDC authorization code and PKCE S256 handoff | Existing Dashboard V1 contract; exact identity provider and live Sentinel integration pending |
| Primary data store | PostgreSQL, with isolated Sentinel schemas/roles or a separately approved database boundary, parameterized SQL and row-level authorization | PostgreSQL is the ecosystem baseline; Sentinel ownership, roles and schema pending |
| Ephemeral coordination | Valkey for bounded rate counters, short-lived coordination and authenticated invalidation only | Existing engine; Sentinel ACLs and TLS route pending. PostgreSQL remains authoritative for durable account, entitlement, policy and event records |
| Search and event exploration | OpenSearch for indexed security-event search where needed, with tenant authorization applied before every result | Existing engine; Sentinel indexes, retention and access identity pending |
| Realtime user events | Authenticated native WebSocket delivery through the Digital Hanif dashboard, with PostgreSQL durable event/outbox state and Valkey invalidation | Existing Dashboard V1 design; native transport and Sentinel event contract pending. No periodic polling |
| Public ingress | Caddy as the only public application ingress | Ecosystem architecture requirement; Sentinel routes pending |
| Cross-host service links | Dedicated WireGuard peer routes plus verified TLS, scoped service identities and exact allowlists | Founder-approved ecosystem requirement; Sentinel peer and service identity pending. Same-host calls stay local |
| Browser challenge | Cloudflare Turnstile with server-side token validation and action/hostname checks | Founder-approved requirement; site keys and production contract pending |
| Secret handling | Server-side approved secret store with references in configuration | Required; provider and store references pending |
| Abuse and network reputation | Server-side signals for IP reputation, VPN/proxy/hosting-network classification and rate controls | Functional need approved; provider and implementation choices pending |
| Subscription and billing | Server-verified purchase and entitlement flow surfaced in the Digital Hanif dashboard | Paid product approved; payment provider and plan details pending |

### Technology rules

- PostgreSQL is the only relational database. SQLite is prohibited in development, testing and production.
- The browser never receives database, Valkey, OpenSearch or provider credentials. It cannot submit a trusted Sentinel decision or self-assign a tenant, role or entitlement.
- Authentication remains the responsibility of the approved identity layer. Sentinel supplies risk and policy decisions and cannot silently authenticate a user or replace normal authorization.
- Valkey is not the durable source for balances, policies, entitlements or event history. OpenSearch is an index and must not weaken the authoritative tenant check.
- Browser fingerprint implementation, IP reputation vendor, proxy/VPN classification source, billing provider, secret-store product and Sentinel service deployment shape are not selected yet. Do not add vendor-specific code or public availability claims until reviewed.
- FCC Paperclip is the internal workforce and governance project. It is not Sentinel’s customer identity system or the Digital Hanif product Super Admin runtime.

Reference architecture records: [Dashboard V1 checkpoint](https://github.com/digitalhanif/digitalhanif.com/blob/digitalhanif-v2/design-references/orbit-05/dashboard-v1/README.md), [FCC ecosystem coordination policy](https://github.com/digitalhanif/founder-command-center/blob/main/docs/ECOSYSTEM-COORDINATION-POLICY.md), [FCC project registry](https://github.com/digitalhanif/founder-command-center/blob/main/organization/projects.json).

## Security architecture requirements

These are requirements for later design and implementation. They do not claim that a deployed architecture or integration exists.

- Keep public traffic at the approved application ingress. Do not expose Sentinel control APIs, data stores or internal service ports directly to the internet.
- Use authenticated, encrypted service-to-service channels, dedicated service identities, scoped credentials and server-side secret storage.
- Use private WireGuard routes for cross-host internal communication, with exact peer and destination allowlists. WireGuard supplements application authentication and does not replace it.
- Verify Cloudflare Turnstile tokens on the server, bind validation to the expected action and hostname, reject expired or reused challenges, and rate-limit verification.
- Authenticate and authorize each request, tenant, application, event query and policy mutation. Do not trust IDs or policy decisions supplied by the browser.
- Protect mutations with exact-origin checks, CSRF defenses where cookies are used, strict input schemas, parameterized SQL and output encoding.
- Keep security events tenant-scoped. Prevent one customer from reading another customer’s IP, device, account or event records.
- Minimize fingerprint and IP data. Prefer purpose-bound derived risk signals where possible. Define retention, deletion, export, access and audit policies before collection.
- Keep raw credentials, session tokens, challenge tokens, full fingerprints and unnecessary personal data out of logs and analytics.
- Rate-limit account flows and API operations. Use bounded retries, replay protection, idempotency and concurrency controls.
- Use append-only audit records for policy changes, privileged access and security decisions. Protect audit integrity and limit access.
- Define incident response, provider outage, false-positive appeal, rollback and policy-disable procedures.
- Publish clear privacy and service terms before collecting Sentinel data. Obtain required consent and give customers clear notice of configured enforcement.

## VPN and proxy policy

VPN/proxy handling is configurable policy, not a universal blanket block. A tenant or protected application may allow, deny or challenge traffic according to its approved policy and entitlement. The system must distinguish a detection signal from a confirmed identity or threat.

Where traffic is denied, provide an accessible explanation and a safe route to review or recover account access. Support false-positive review and policy audit. Do not expose detection thresholds, provider secrets or bypass instructions in the customer interface.

## Commercial service and entitlements

Sentinel is a paid product. Exact pricing, tiers, quotas, included checks, supported regions, service-level commitments and billing provider are pending product and commercial approval. Do not invent price points, free allowances, supported integrations or availability claims.

The Digital Hanif dashboard is the customer’s management surface. Purchase and subscription changes must use the approved billing system, record durable entitlements, and take effect through server-side authorization. Subscription cancellation, expiry, failed payment, refund and plan-change behaviour require a defined lifecycle before billing integration.

## Data and event categories

Potential event categories include:

- Registration and login security checks.
- Challenge issued, passed, expired or rejected.
- Session risk changes, revocation and recovery.
- VPN/proxy decision outcome and policy version.
- Rate-limit or abuse-control action.
- Tenant application enrollment and configuration change.
- Administrative access, support action and entitlement change.
- Provider or security-check availability state.

Store only data necessary for the stated security purpose. Define event schemas, retention windows, deletion behaviour, user access and export rules before implementation. Security event history must not become an unapproved source for model training, advertising or unrelated profiling.

## Delivery phases and gates

1. **Product and threat model:** define supported users, protected apps, data purposes, retention, false-positive handling, service boundaries and abuse cases.
2. **Identity and policy contract:** define signed service requests/results, tenant and application identity, replay prevention, failure semantics and versioned policy decisions.
3. **Super Admin governance:** define RBAC, approvals, audit, plan/entitlement management, support access and rollback.
4. **Customer dashboard:** implement purchase-aware enrollment, application setup, permitted VPN/proxy preferences, event history and account recovery UX.
5. **Security integrations:** implement server-verified challenge, abuse/rate checks, privacy-scoped device signals and session risk after provider contracts are approved.
6. **Isolated testing:** test tenant isolation, authorization bypass, replay, forged client results, credential stuffing, challenge abuse, proxy false positives, outage handling, event privacy, retention and deletion.
7. **Pilot and rollout:** begin with an explicitly approved non-production integration. Expand only after security, privacy, reliability and support acceptance.
8. **Production gate:** require explicit Founder approval after independent end-to-end tests, verified service identities, private routes, operational monitoring, rollback and customer terms are ready.

## Open decisions

- Final plan names, prices, quotas, billing provider and regional availability.
- Which Digital Hanif services Sentinel protects in each rollout phase.
- Provider choices and exact integration contracts for challenge, IP reputation and device-risk signals.
- Data retention periods and precise fingerprint/IP fields.
- Tenant policy boundaries and the appeal/support process.
- Availability targets and outage behaviour for each check.
- Super Admin role matrix and required approval levels.
- Customer-facing legal terms and privacy notice.

Until these decisions and acceptance gates are complete, Sentinel remains a scoped product plan. Do not claim production availability or enable real enforcement.
