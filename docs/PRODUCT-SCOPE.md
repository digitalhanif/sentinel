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
