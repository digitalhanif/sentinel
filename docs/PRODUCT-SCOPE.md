# Sentinel product scope

**Status:** Product scope and requirements  
**Owner:** Digital Hanif  
**Repository:** `digitalhanif/sentinel`  
**Product/security architecture:** Approved scope  
**Runtime, pricing and production integrations:** Not yet specified or verified

Sentinel is an independent commercial, paid security product governed by Digital Hanif Super Admin. The standalone Sentinel product must be completed and independently security-accepted first. Only then will its service be integrated into Digital Hanif website account flows and offered through the Digital Hanif user dashboard. After that integration, customers can purchase Sentinel and manage their subscription, protected applications, security preferences and account events there. Do not make Sentinel a dependency of Digital Hanif authentication while Sentinel itself is incomplete. Product billing, subscription terms, exact plan features and rollout dates require separate approval.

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

This is a downstream integration phase, not the first Sentinel build task. After the standalone Sentinel product is complete and passes independent security acceptance, it may provide risk decisions to Digital Hanif account entry points, including registration, login, session-risk checks and protected account changes. Digital Hanif remains responsible for authenticating users, verifying identity-provider assertions, enforcing authorization and protecting sessions. Define and test the service contract before integration; Sentinel must not become a dependency of the website’s login before this gate passes.

Sentinel must not become a single point of silent bypass. Define explicit outcomes for unavailable checks: fail closed for high-risk or required checks, and use only a documented, narrowly scoped fallback for lower-risk checks. Never trust a browser-supplied “verified” result.

## Technology baseline and integration boundaries

This section derives from the approved DigitalHanif.com Dashboard V1 architecture, the recovered DH Sentinel P0 security architecture approved on 9 December 2026, and the existing FCC service inventory. It distinguishes locked technology direction from integrations that are still pending verification. It does not claim that Sentinel is deployed.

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

### Recovered P0 security architecture (9 December 2026)

The following architecture was approved/locked as product direction. “Locked” records intended use; it does not mean the component is deployed, integrated or security-verified.

| Component | Approved purpose | Current implementation status |
| --- | --- | --- |
| FingerprintJS v5+ | Browser/device fingerprint as a privacy-conscious recognition and risk signal | Integration unverified; never use as authentication by itself |
| IP-API.com Pro (Founder-reported paid subscription) | Server-side IP risk enrichment; consume documented proxy/VPN/Tor and hosting flags where available | Provider selected by Founder; plan details, API credential reference, exact limits and live integration unverified. Never expose the key to the browser or persist full provider payloads by default |
| Authelia | Reuse for SSO, MFA, authentication and access-control integration, including WebAuthn/passkeys where suitable | FCC image availability was recorded; Sentinel integration and fit with the central Digital Hanif identity contract remain unverified |
| WireGuard | Encrypted private network for restricted service communication | Existing FCC interfaces are not a Sentinel peer; dedicated Sentinel routes/identities remain pending |
| nftables | Host firewall and traffic isolation | Existing FCC rules do not prove Sentinel policy; exact service allowlists and validation remain pending |
| Caddy | TLS and reverse-proxy ingress | Existing Caddy is the ecosystem baseline; Sentinel routes and mTLS remain pending |
| PostgreSQL | Device registry, users, sessions, policies and audit records | Ecosystem database baseline; Sentinel database boundary, roles and migrations remain pending |
| n8n | Governed security automation/workflow orchestration | FCC has n8n; Sentinel workflows and boundaries are pending. It is not Sentinel customer identity or Super Admin |
| YubiKey; FIDO2/WebAuthn | Optional hardware security keys, passkeys and phishing-resistant authentication | Integration and supported-device testing pending |
| TPM 2.0 | Hardware-backed keys and device attestation on supported devices | Pending; browser-only access cannot provide complete BIOS, motherboard, serial-number or TPM measurements |
| Cloudflare Turnstile | Public browser-flow challenge with server-side verification | Approved in this scope; production site keys and exact verification contract pending |

The architecture also calls for hardware/firmware identity signals, cryptographically verifiable device identity and supported-device attestation, continuous session validation, access revocation, Zero Trust checks on sensitive access, deterministic policy decisions, admin step-up security, and fail-closed outcomes when a required verification cannot be established.

### IP-API.com Pro integration starting contract

Begin with a server-only, replaceable IP intelligence adapter. Resolve the client IP only from the verified Caddy forwarding boundary; ignore browser-supplied forwarding headers. Use the provider HTTPS Pro endpoint from the backend, keep its key in the approved secret store, and redact the key-bearing request URL from application, proxy and audit logs. The provider documents proxy as a combined proxy/VPN/Tor-exit signal and hosting as a hosting/data-center signal. These are probabilistic risk inputs, not proof of user identity or a standalone reason to deny access. [IP-API JSON API documentation](https://ip-api.com/docs/api:json)

Request only fields needed for the security decision. Convert the response into a small internal result (provider status, proxy signal, hosting signal, optional country/ASN only when policy needs them, and observation time); do not keep the full response by default. Apply per-user/IP rate controls, short bounded timeouts, response-schema validation and idempotent event handling. Define how high-risk checks fail closed and how lower-risk checks recover during provider outage before enabling enforcement. Do not put credentials in GitHub, frontend code, browser storage or support logs.

First implementation sequence: (1) record the secret reference and plan limits without the secret value; (2) verify the actual Pro subscription supports HTTPS/commercial use and confirm applicable request quotas; (3) add the adapter contract and mocked tests for valid, invalid, timeout, rate-limit and malformed responses; (4) test trusted Caddy client-IP extraction and IPv4/IPv6; (5) run an isolated live smoke test only after Founder-controlled secret provisioning; (6) measure false positives and approve policy behavior before enabling blocking. Continuous admin checks were proposed at 15–30 second intervals; do not implement browser polling for this. Use authenticated event-driven checks and define session/step-up semantics in the protocol.

Cryptographic direction recorded in the recovered P0 scope: Argon2id for password hashing; AES-256-GCM for authenticated encryption; SHA-512 only where an appropriate hash is required; HMAC-SHA-512 for message integrity/authentication; public-key cryptography for device identity; and TLS for transport. Key derivation, key storage/rotation, protocol details and cryptographic review are implementation gates; do not invent a custom cryptographic protocol.

Browser fingerprints can be spoofed and must remain one risk input among several. Complete firmware/hardware measurements and TPM attestation need a supported native device component and attestation mechanism; a normal web page cannot read those hardware values directly. Device data must be minimized, purpose-bound, access-controlled, retention-limited and excluded from unrelated profiling or model training.

Open-source-first, build-once/reuse, no mandatory paid APIs, no vendor lock-in, customer-owned infrastructure, deterministic security decisions, privacy-conscious identification and mandatory regression/governance checks are mandatory design policies. The FCC was identified as the first internal implementation environment; production or customer availability is not implied.

### Technology rules

- PostgreSQL is the only relational database. SQLite is prohibited in development, testing and production.
- The browser never receives database, Valkey, OpenSearch or provider credentials. It cannot submit a trusted Sentinel decision or self-assign a tenant, role or entitlement.
- Authentication remains the responsibility of the approved identity layer. Sentinel supplies risk and policy decisions and cannot silently authenticate a user or replace normal authorization.
- Valkey is not the durable source for balances, policies, entitlements or event history. OpenSearch is an index and must not weaken the authoritative tenant check.
- The recovered P0 architecture names FingerprintJS v5+, Authelia, WireGuard, nftables, Caddy, PostgreSQL, n8n, YubiKey/FIDO2-WebAuthn and TPM 2.0 as selected or proposed components. Their exact integration contracts, current versions, deployment and verification remain pending. The Founder reports an existing paid IP-API.com subscription for IP risk enrichment; this provider selection is now recorded, while credentials, subscription limits and live integration remain unverified. No additional mandatory paid security API is approved; keep the adapter replaceable and avoid vendor lock-in. Billing provider, secret-store product and Sentinel service deployment shape remain unselected.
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

The order is mandatory: finish the standalone DH Sentinel product first, then integrate Sentinel into Digital Hanif website services. The website cannot depend on an incomplete Sentinel deployment.

1. **Standalone product definition:** finish threat model, product boundaries, customer/tenant model, data purpose and retention, privacy terms, false-positive handling, and service outage behavior.
2. **Standalone Sentinel foundation:** implement Sentinel identity and administration boundaries, policy/API contracts, deterministic policy engine, device/IP signal adapters, event/audit model, isolated customer tenancy, and secure service-to-service interfaces.
3. **Standalone Super Admin and customer service:** build product governance, plans/entitlements, protected-application enrollment, customer security preferences, event review, recovery/support processes, and the paid-service lifecycle.
4. **Complete security integrations:** integrate approved components including FingerprintJS, IP-API Pro and server-verified Turnstile behind replaceable server-side adapters. Add FIDO2/WebAuthn and supported-device TPM attestation only with verified platform support.
5. **Standalone acceptance:** verify tenant isolation, authorization bypass, replay, forged client results, credential stuffing, challenge abuse, provider timeout/rate-limit behavior, proxy false positives, revocation, event privacy, retention/deletion, backup/restore, and rollback.
6. **Independent Sentinel pilot and completion gate:** operate the product in an explicitly approved isolated environment; close security, reliability, privacy, support and billing gaps. Do not connect production Digital Hanif login yet.
7. **Digital Hanif integration:** after standalone completion and Founder approval, add the verified Sentinel service contract to Digital Hanif registration, login, session-risk and protected account-change flows. Verify private routes, service identities, failure policy and end-to-end security independently.
8. **Production rollout:** require explicit Founder approval after the standalone and integration gates both pass, with monitoring, customer terms, incident ownership and rollback ready.


## Founder-approved security expansion

These requirements extend the standalone product. P0 is required before launch. P1 and P2 are phased releases.

| Priority | Capability | Acceptance outcome |
| --- | --- | --- |
| P0 | Account takeover detection | Correlate authenticated account events, suspicious access and recovery changes; provide revocation and review. |
| P0 | Device-bound cryptographic sessions | Require proof of possession of the enrolled device key for protected session refresh and sensitive access. Reject copied bearer cookies on unsupported or unverified devices for protected actions; supported native/browser mechanisms must be independently verified. Manage revocation, rotation, recovery and short session lifetimes. Never rely on fingerprint or IP alone. |
| P0 | Session hijacking detection | Recognize unexpected session/device/network transitions, enforce replay protection, revoke sessions and require step-up as appropriate. |
| P0 | Impossible travel detection | Compare timestamped approximate locations with uncertainty and VPN/mobile-network effects; challenge suspicious transitions. |
| P0 | Stolen credential detection | Check compromised credentials with a privacy-preserving approved source; never transmit plaintext passwords or complete password hashes to external services. |
| P0 | Device trust score | Explainable, versioned risk rules, with unknown evidence and cryptographic assurance represented separately. |
| P0 | Adaptive MFA | Require action-bound step-up for elevated risk, with accessible recovery. |
| P0 | API abuse and replay protection | Scoped service authentication, signed request binding, expiry, atomic replay prevention, quotas and audit events. |
| P0 | Tamper-evident audit logs | Append-only authorized records, integrity verification, independent protected checkpoints, rotation and retention. |
| P1 | Behavioral anomaly detection | Purpose-limited security event correlation, confidence and reason codes; no unrestricted AI enforcement. |
| P1 | IP, ASN and country allow/block lists | Versioned tenant policies, IPv4/IPv6, CIDR validation, explicit precedence and recovery. |
| P1 | Disposable email detection | Maintain a replaceable domain classification source, reviewed false positives and configurable policy. |
| P1 | TLS fingerprinting (JA4) | Collect at the authorized edge that actually terminates client TLS; bind provenance, minimize retention and respect licensing. |
| P1 | Security incident management | Tenant-scoped incident timelines, assignment, status, severity, response actions and audit. |
| P1 | Threat intelligence integration | Replaceable approved feeds with provenance, freshness, confidence and outage handling. |
| P1 | Security webhooks and alerts | Signed tenant-scoped events, safe destinations, replay protection, retries and delivery history; realtime dashboard via WebSocket. |
| P2 | SIEM integration | Tenant-scoped, authenticated exports with data minimization, documented schema and delivery health. |

No additional paid provider is selected. Implement the features in isolated Sentinel development before Digital Hanif website integration. A signal alone cannot establish identity. Each launch feature requires runtime integration and independent security acceptance.

## Founder-approved second cybersecurity expansion

| Priority | Feature | Delivery requirement |
| --- | --- | --- |
| P0 | Password spraying detection | Correlate attempts across accounts without retaining submitted passwords. |
| P0 | Distributed bot detection | Correlate scoped IP, device and rate signals across attack patterns. |
| P0 | Session fixation protection | Rotate session identifiers after authentication and privilege changes. |
| P0 | API request signing | Use established authenticated request protocols, bounded timestamps and replay protection. |
| P0 | Account enumeration protection | Uniform public responses and bounded timing for account and recovery flows. |
| P0 | Security key cloning indicators | Evaluate authenticator counter anomalies where supported; account for synced keys and zero counters. |
| P0 | Vulnerability management | Scan dependencies, images and authorized services; triage remediation and independently verify fixes. |
| P1 | DNS tunnel detection | Detect patterns on explicitly authorized DNS infrastructure, with retention and false-positive review. |
| P1 | Browser integrity monitoring | Correlate observable tampering signals and distinguish unknown from verified evidence. |
| P1 | Honeytokens | Use tenant-scoped inert canary credentials or resources with audited alerting and no production privileges. |
| P1 | ASN reputation intelligence | Combine approved network signals with versioned policy and explainable outcomes. |
| P1 | Behavioral risk analysis | Use purpose-bound security event correlation. |
| P1 | Security policy simulator | Run versioned proposed policies against authorized historical or synthetic events without enforcing them. |
| P1 | Automated incident response | Deterministic, scoped revocation and alerts with human review for high-impact actions and audit records. |

### Approved open-source-first technology candidates

Reuse existing PostgreSQL, Valkey, OpenSearch, WireGuard, nftables, Authelia, Caddy, n8n, FingerprintJS and Cloudflare Turnstile. Use the existing IP-API Pro subscription for network enrichment. Candidate integrations for the expanded product: SimpleWebAuthn (passkeys), TPM2-Tools or Keylime (native attestation), Zeek and Suricata (authorized network monitoring), Trivy and OWASP ZAP (vulnerability assessment), MISP and abuse.ch feeds (threat intelligence). Maintain replaceable adapters. Verify compatibility, current license, commercial SaaS use, feed terms, data handling and redistribution requirements before activating each candidate. No additional paid subscription or live infrastructure change is authorized by this scope. Proprietary policy, device/session intelligence, product dashboards and incident orchestration remain Sentinel components.

## Founder-approved P0 network privacy and cryptographic security

High-assurance security is defined by verifiable controls and independent acceptance, without implying military certification.

- Require TLS 1.3 for supported external and internal service routes; validate certificate chains, names and expiry, and use mutual TLS for privileged service identities. Reject insecure downgrades.
- Keep private cross-host communication on dedicated WireGuard peers with narrow routes and application-layer authorization. Enforce default-deny ingress and egress, IPv4/IPv6 parity, least privilege and network segmentation.
- Support authenticated encrypted DNS (DoH/DoT) where managed clients or infrastructure support it. Configure trusted resolvers, fail behavior and DNS monitoring boundaries; ISP-visible destination/timing metadata may still exist.
- Protect sensitive stored records using authenticated encryption (AES-256-GCM), unique nonces and authenticated tenant/record context. Keep encryption keys separate from data using versioned managed keys; apply envelope encryption, rotation, backup and recovery procedures.
- Use Argon2id for password storage, cryptographically secure random tokens, established signing and proof-of-possession protocols, short-lived credentials, replay resistance, and constant-time secret comparison where appropriate.
- Enforce cryptographic device-bound session protection, WebAuthn verification and supported TPM-backed attestation. Define platform assurance and recovery explicitly.
- Protect key material through least privilege, dedicated service identities, audited access, revocation, rotation, and supported hardware-backed key storage for high-assurance deployments.
- Maintain algorithm agility, cryptographic inventory, published configuration baselines and dependency updates. Use maintained libraries and independently reviewed protocols. Evaluate standards-based post-quantum migration as a separate compatibility phase.
- Require tamper-evident audit checkpoints, restricted log access, encrypted backups, restore tests, certificate/key expiry alerts, and independent validation of transport, identity, key lifecycle and tenant isolation.
- Do not claim traffic anonymity, immunity to compromise, or formal military/FIPS certification without applicable independent certification and evidence. 

## Founder P0 internal transport rule

All Sentinel internal network communication across service or host boundaries must traverse authenticated dedicated WireGuard routes, including API, identity, event relay, PostgreSQL, Valkey, OpenSearch, analytics, automation, management and native collector backchannels. Internal services must bind to their designated private interfaces, use narrowly scoped peer addresses and AllowedIPs, authenticated TLS with service-level identity, and default-deny firewalls for IPv4 and IPv6. Same-process and Unix-domain-socket communication has no network route; any exception for same-host TCP or unpublished container bridges requires explicit Founder acceptance. Prevent direct-route fallback when the WireGuard link is unavailable. Public browser HTTPS and approved external provider calls occur through designated authenticated ingress/egress boundaries. Verify effective routes and negative unauthorized access before activation.

## Founder-approved Sentinel Secure Tunnel — Zero Trust Private Access

Sentinel provides WireGuard-based private access for its internal services and, as an entitled commercial module, customer applications and managed devices. Customer application connectors and authorized devices receive independent scoped cryptographic identities.

- Three tunnel types: internal service, customer application connector, and managed device access.
- Controlled peer enrollment, key ownership verification, tenant-specific non-overlapping address allocation, narrow AllowedIPs and route authorization.
- Tenant isolation, deny-by-default network and application policies, destination/port allowlists, device verification and action-level authorization.
- Private gateway control plane with mTLS, explicit service identities, audited provisioning, key rotation, expiry, revocation and fail-closed route handling.
- Realtime tunnel health and session telemetry (handshake, connection/disconnection, peer state and permitted traffic metadata), tenant-scoped history and alerts via WebSocket.
- Super Admin manages platform policies, plans, entitlement limits, gateway health and audited support. Customers manage authorized connectors, devices, routes, policies and their own tunnel logs.
- Restrict egress and lateral access, prevent route conflicts, IP/MAC impersonation, unauthorized peer traffic and cross-tenant access. Enforce IPv4 and IPv6 independently.
- Design customer connector installation and enrollment with signed artifacts, one-time enrollment, credential rotation, recovery and rollback.
- Pilot in isolated networks with positive and negative packet tests, revocation, failover, throughput/load and route restoration evidence. Do not activate customer or production routes until independently accepted.

Commercial scope is private access to authorized applications and infrastructure. Exact pricing, capacity, supported platforms, gateway topology and entitlement limits remain open product decisions.

## Founder-approved P0 global session revocation

Customer-authorized administrators can suspend and revoke a subject across integrated applications, browsers, devices, API access and managed tunnels. PostgreSQL is authoritative for suspension and revocation epochs. Publish durable invalidations via the outbox, Valkey and authenticated WebSockets. Every application must independently enforce current suspension at access boundaries, reject new login and refresh, terminate active streams/tunnels and cancel supported jobs. Use short-lived leases for distributed workers and acknowledge revocation per application; show pending or unreachable integrations honestly. Require tenant-scoped privileged authorization, step-up, reason, audit, idempotency and explicit audited restoration. Already committed operations are not reversed. Reuse of old credentials and sessions remains denied after restoration; fresh authentication is required. Verify end-to-end with two tenants and disconnected consumers.

## Founder-approved subscribed customer realtime dashboard and webhooks

Active Sentinel subscribers receive tenant-scoped realtime security activities and notifications in the Digital Hanif customer dashboard. The standalone product implements and independently accepts this capability before website integration.

- Show authenticated security activity, session/device/IP changes, policy outcomes, incidents, tunnel health, revocation progress and administrator actions as permitted by role and entitlement. Include event time, severity, status and safe reason codes.
- WebSocket-only dashboard updates with authorized subscriptions, reconnect snapshots, durable PostgreSQL outbox and Valkey scoped invalidation. No periodic HTTP polling. Recheck membership, entitlement and revocation on every delivery or command.
- Customer administrators can add, verify, edit, pause and revoke webhook endpoints; select supported event types, severity and application scope; manage signing key rotation and inspect delivery status.
- Deliver signed versioned events over HTTPS with unique event IDs, timestamps, replay protection, idempotency, bounded retries, queue limits, circuit breaking and delivery audit. Treat third-party URLs as untrusted: block private, loopback, link-local, metadata and reserved destinations; validate resolved addresses and redirects, enforce dedicated restricted egress and destination ownership verification.
- Minimize outbound payloads. Omit raw fingerprints, tokens, credentials, DNS content and sensitive personal data by default. Require explicit authorized export scope for additional fields.
- Suspend delivery and subscriptions on entitlement expiry or revocation; isolate tenants and support authorized replay of failed delivery without duplicate side effects. Record retry, permanent failure, receipt and disabled endpoint status.
- Define customer plan quotas, retention, delivery latency and availability targets during commercial planning. Validate reconnect, webhook SSRF, DNS rebinding, rotation, outbox replay and tenant isolation before launch.

## Founder-approved Super Admin security operations views

The Digital Hanif Super Admin Sentinel console provides distinct realtime monitoring views for first-party Digital Hanif services and subscribed customer tenants. First-party alerts cover Digital Hanif websites, accounts, APIs, devices, managed tunnels and integrated services. Customer monitoring is tenant-filterable with separate severity queues, incident counts, service health, acknowledgment and escalation status. The default cross-tenant operational view displays minimized incident metadata and aggregate security signals; raw IP, fingerprint, DNS content and private customer records require explicit authorized purpose-bound access, support reason, step-up, expiry and audit. Customer-specific containment actions are subject to delegated tenant authority and scoped entitlements. Deliver updates through authenticated WebSockets with PostgreSQL authoritative data and Valkey invalidation. Apply role-specific authorization, tenant isolation, retention, notification preferences, alert deduplication, incident assignment and tamper-evident audit. Verify that first-party and customer contexts cannot be accidentally combined in queries, exports or response actions. No production integration before standalone acceptance.

## Founder-approved commercial baseline (USD)

| Plan | Monthly | Annual (20% discount) | Apps | Monthly checks | Managed devices | Included tunnels | Webhooks | Retention |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| Essential | $19 | $182.40 | 1 | 10,000 | 10 | Add-on | 1 | 30 days |
| Professional (flagship) | $49 | $470.40 | 5 | 100,000 | 50 | 3 | 5 | 90 days |
| Business | $149 | $1,430.40 | 20 | 500,000 | 250 | 10 | 20 | 180 days |
| Enterprise | Custom | Custom | Custom | Custom | Custom | Custom | Custom | Custom |

Monthly add-ons: additional application $5; additional 10,000 security checks $5; additional tunnel $5; additional 10 managed devices $5; dedicated gateway from $49. Essential standard support; Professional and Business priority support; Enterprise dedicated support. Core security, including device-bound sessions and revocation, applies across paid tiers. Professional and Business include advanced management, and Enterprise custom governance. Enforce entitlements server-side; define check counting and fair-use/overage behavior before billing. Approved commercial baseline, subject to pilot cost validation before publication or charging.

## Founder-approved Sentinel Connect — customer website security checkpoint

Subscribed customers can integrate Sentinel's interactive security checkpoint into their own websites and SaaS login, registration, recovery and sensitive action flows. Deliver in sequence: first-party JavaScript collector and backend SDK, WordPress plugin, then enterprise reverse proxy/gateway. Customer dashboard supports protected-domain enrollment and ownership verification, exact allowed origins, server-side application credentials, policy configuration, branded accessible checkpoint UI, VPN/proxy preferences, and realtime activities and webhooks. Browser collects approved signals and displays outcomes; the authenticated customer backend calls Sentinel over the authorized private connection, validates signed scope-bound short-lived decisions, consumes them once and independently enforces authentication and authorization. Never accept a client-side success flag. Required controls include tenant entitlement, domain proof, replay protection, origin and CSRF validation, rate limits, secure configuration and key rotation, outage/fail-closed handling, accessible recovery and revocation. Custom branding cannot conceal required notices or compromise security. Package signed/versioned SDK and plugin releases, maintain dependency and compatibility review, and provide integration docs and independent bypass tests before rollout.

## Founder-approved product documentation

Digital Hanif plans a searchable Documentation Center at docs.digitalhanif.com, with independent product sections: /sentinel/, /zoyi/, /keyora/, /dh-chat/ and /crawly/. Sentinel documentation develops alongside implementation: getting started, website/WordPress setup, browser and backend SDK, security checkpoint, domain verification, authentication and device verification, WireGuard tunnels, policy configuration, customer dashboard, realtime alerts, webhooks, API reference, incident workflow, troubleshooting, best practices, changelog and release notes. Use the approved Digital Hanif Prism identity (official logo, typography, colors, animated product icons and light/dark themes), with documentation-specific collapsible sidebar, global search, table of contents, reading progress, interactive code examples and animated copy feedback. Use responsive accessible layouts, versioned runnable examples, screenshots and videos where useful; distinguish released and unavailable features. Public guides must exclude customer secrets, internal network details, privileged bypass information and unapproved deployment claims. Maintain documentation release gates with every module. The planned hostname and publication remain pending approved deployment.

## Founder P0 separate API surfaces

Digital Hanif first-party internal APIs and subscribed customer Sentinel Connect APIs have distinct path namespaces, service identities, authorization policies and ingress routes. Internal APIs are reachable only over approved dedicated WireGuard/mTLS network paths with internal credentials; customer API credentials cannot authenticate to them. Customer-facing integration endpoints use a separately registered public HTTPS API host/path namespace with exact routing through Caddy and an authenticated, isolated backend boundary. Tenant-bound credentials, scopes, entitlements, quotas and rate limits are mandatory; customers cannot select internal upstreams or tenants. Maintain independent API inventories, OpenAPI contracts, signing contexts, key audiences and logs. No generic proxy, shared service token or route fallback crosses these boundaries. Exact hostnames and paths are implementation decisions to be reviewed before activation. Test public and customer-token denial against internal routes, including encoded paths, alternate hosts and IPv6.

## Founder-approved website and application security scanner

Authorized customers can schedule or manually trigger scans against verified application assets and explicitly authorized server connectors. Include SQL injection, XSS, CSRF, SSRF, vulnerable dependencies, TLS/security-header checks, exposed secrets, defacement, malicious files, file integrity, and WordPress core/plugin/theme vulnerability signals. Candidate engines are OWASP ZAP, Nuclei, ClamAV, YARA, Trivy and Wazuh subject to compatibility, commercial licensing and deployment review. Use non-destructive, bounded scan profiles, exact target allowlists, ownership verification, rate caps, isolated workers and safe egress. Active probes require explicit target authorization. Findings are tenant-scoped with severity, evidence redaction, remediation instructions, review, false-positive handling and realtime alerts. Integrate validated attack-blocking policies at an authorized WAF/gateway; scan observations do not automatically establish exploitability. Never scan arbitrary third-party assets or perform unapproved destructive remediation. Core product and scanner service acceptance precede production integration.

## Founder-approved Application Malware Protection and Server Agent

Provide a separate malware protection module for authorized websites and application servers. Support Linux and Windows server agents with signed artifacts, explicit enrollment, scoped service identity and private WireGuard management. Capabilities include scheduled and on-demand scans, upload quarantine and malware scanning, file integrity and defacement monitoring, suspicious web shell indicators, ransomware behavior indicators, realtime notifications/webhooks, trusted signature updates and audited recovery. Candidate engines include ClamAV, YARA and Wazuh subject to compatibility and commercial license review. Agent collectors use least privilege, bounded CPU/memory/IO and explicit monitored paths. Scan isolated copies or quarantined files where feasible. Quarantine must preserve recoverability and evidence, require authorized policy and prevent arbitrary deletion; privileged process isolation and destructive cleanup require explicit approved action. Signature updates must authenticate provenance and support rollback. Public URL scanning cannot inspect private server files or guarantee absence of malware; show coverage and scan freshness. Independently test malware fixtures, false positives, quarantine/restore, resource limits, agent revocation and tenant isolation before release.

## Founder-approved final cybersecurity expansion and scope freeze

| Module | Delivery requirement |
| --- | --- |
| WAF | Realtime application attack blocking through authorized gateway, versioned rules and safe rollback. |
| Virtual patching | Temporary scoped mitigations with expiry, evidence and independent regression checks. |
| DDoS integration | Upstream mitigation provider integration and bounded origin admission; do not promise volumetric mitigation from a single VPS. |
| Security posture management | Authorized infrastructure configuration checks and remediation guidance. |
| Attack surface management | Discover and monitor only approved customer-owned assets and exposure. |
| TLS certificate monitoring | Validate hostname, chain, expiration and configuration; notify owners. |
| Software supply chain security | Dependency, artifact, SBOM and signature verification workflows. |
| Backup security monitoring | Verify backup integrity, freshness, access and restore readiness. |
| Incident forensics | Preserve authorized scoped evidence with chain of custody, retention and restricted access. |
| Security compliance reports | Evidence-based control reports; do not imply independent certifications. |

Founder approved this expansion and directed development to resume. Prioritize core P0 security, build integration, tests and delivery of approved product before adding further capabilities. Any subsequent scope expansion requires a separate decision.

## Framework and web server compatibility targets

Sentinel Connect uses framework-independent versioned REST contracts plus first-party browser SDK, maintained language adapters and gateway/agent integrations. Initial supported-target matrix: Next.js/React, Vue, Angular, Svelte, Node.js/Express/NestJS, Python/Django/Flask/FastAPI, PHP/Laravel/Symfony, ASP.NET Core, Java/Spring Boot, Go, Rust, WordPress/WooCommerce and Drupal. Web server and gateway targets: Nginx, Apache, Caddy, IIS, Traefik, HAProxy, LiteSpeed and OpenLiteSpeed. Linux/Windows server agents and WireGuard connectors are separate supported targets. Maintain platform-specific guides, tested version ranges, integration capabilities and explicit known limitations. Generic HTTPS/REST connectivity does not guarantee complete feature parity. Publish compatibility only for independently tested combinations; prioritize SDK/gateway contracts before individual adapters.

## Open decisions

- Final plan names, prices, quotas, billing provider and regional availability.
- Which Digital Hanif services Sentinel protects in each rollout phase.
- Exact integration contracts, compatibility and licensing review for the recovered P0 components; IP-API.com Pro is Founder-reported, but subscription limits and the live contract still need verification.
- IP-API Pro subscription limits, retention/processing terms and exact response fields; no additional paid reputation provider unless separately approved.
- Data retention periods and precise fingerprint/IP fields.
- Tenant policy boundaries and the appeal/support process.
- Availability targets and outage behaviour for each check.
- Super Admin role matrix and required approval levels.
- Customer-facing legal terms and privacy notice.

Until these decisions and acceptance gates are complete, Sentinel remains a scoped product plan. Do not claim production availability or enable real enforcement.
