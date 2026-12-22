# DH Sentinel threat model — Phase 1

**Status:** Phase 1 working baseline; Founder review required before implementation gates  
**Product order:** Complete and independently security-accept standalone Sentinel before integrating it with Digital Hanif website account flows.  
**Last revised:** 2026-12-22

## Purpose and security objective

Sentinel is a paid, multi-tenant security product. It evaluates account/device/session and network signals, applies versioned deterministic policy, and returns an auditable risk outcome to an authorized application. It does not authenticate a user, replace the application’s authorization checks, or silently bypass an application’s controls.

This baseline identifies assets, trust boundaries, abuse cases, and required mitigations before code and service contracts are built. It is not a penetration test, runtime verification, or production approval.

## Scope

Included in the standalone product:

- Customer and Super Admin identity boundaries, tenant membership, subscriptions and entitlements.
- Protected-application enrollment and service-to-service policy decisions.
- Browser/device risk signals including FingerprintJS, IP network intelligence through the Founder-reported IP-API Pro subscription, and server-verified Cloudflare Turnstile challenges.
- Session risk, security event history, policy changes, access revocation, audit, support and governed automation.
- Optional phishing-resistant authentication with FIDO2/WebAuthn and YubiKey; TPM-backed attestation only for supported native clients.
- Private service communication using the approved WireGuard, TLS and Caddy boundaries.

Digital Hanif website integration is downstream. Do not depend on Sentinel for Digital Hanif login until standalone completion and independent acceptance.

## Assets to protect

1. Account credentials, identity-provider assertions, session identifiers, recovery material and WebAuthn credentials.
2. Tenant membership, protected-application identities, service credentials, policy versions and entitlement state.
3. IP addresses, device fingerprints, network/provider results, security events and user-visible incident records.
4. Policy decision integrity, event/audit integrity, provider credentials and cryptographic keys.
5. Availability and correctness of risk decisions, enrollment, account recovery and customer support.
6. Super Admin controls, approval records, customer data boundaries and rollback capability.

## Trust boundaries

| Boundary | Treat incoming data as | Required boundary controls |
| --- | --- | --- |
| Browser or customer application → public ingress | Untrusted, including IDs, claims, origin headers and any “verified” flag | Caddy is the only public application ingress; HTTPS, exact host/path, schema validation, CSRF/origin controls for cookie mutations, rate limits |
| Caddy → Sentinel application | Trusted only when request arrived through the configured proxy path | Trust forwarding headers only from known Caddy; strip/replace client-supplied forwarding headers; authenticate protected upstreams |
| Sentinel API → tenant data | Untrusted tenant/object identifiers until resolved from authenticated server context | Server-side membership and entitlement checks on every request; parameterized SQL; PostgreSQL row-level authorization and restricted runtime roles |
| Sentinel → IP-API Pro / Turnstile | External provider response and availability are untrusted | Server-only scoped credentials; HTTPS; fixed provider hosts; bounded timeout; strict response/action/hostname checks; redact secrets; provider responses never grant identity |
| Sentinel components across hosts | Private network is not an authorization boundary | Dedicated WireGuard peers and narrow routes; TLS/service authentication; exact destination/port allowlists; no public database/cache/search ports |
| Super Admin and support tools → customer data | Privileged access is high risk | RBAC, step-up authentication, reason and time limits for support access, immutable audit events, least data access |
| Automation/AI analysis → security policy | Suggestions are untrusted until deterministic rules validate them | AI cannot grant access, alter policy, execute tools or suppress audit; only approved deterministic engine returns decisions |

## Threat scenarios and minimum mitigations

| Threat | Example | Required mitigation / acceptance evidence |
| --- | --- | --- |
| Credential stuffing and brute force | Distributed attempts bypass per-IP controls or exploit account enumeration | Layered per-account, per-IP and global throttles; non-enumerating responses; challenge after risk threshold; bounded lockouts and recovery; tests across IPv4/IPv6 and proxy paths |
| Tenant IDOR or authorization bypass | Customer changes tenant/app/event ID to read another tenant | Derive tenant from authenticated membership, not request fields; apply owner/tenant predicate in each query; PostgreSQL RLS and negative cross-tenant tests |
| Forged client risk result | Browser claims Turnstile passed, device is trusted or VPN is absent | Recompute/verify server-side; signed, expiring, replay-protected service requests; never accept client policy outcomes |
| Fingerprint spoofing or collision | Attacker copies, rotates or spoofs a browser fingerprint | Fingerprint remains a probabilistic risk signal only; combine independent signals; allow legitimate device recovery and review; do not use it as a sole identity factor |
| IP/provider false positive | Mobile carrier, shared egress or privacy network is classified as proxy | Treat IP-API proxy/VPN/Tor and hosting results as probabilistic; version policy; support allow/challenge/deny by authorized customer policy; log reason code; offer an accessible recovery/review path |
| Provider outage, delay or malformed data | IP-API or Turnstile times out or returns an unexpected schema | Bounded timeout/retries, circuit breaker and explicit unknown state; fail closed only for required high-risk checks; documented narrow fallback for lower-risk checks; test outage and stale results |
| Session theft or replay | Stolen cookie/token used from a new device or network | Host-only secure HttpOnly sessions, rotation/revocation, origin/CSRF controls, session-risk recheck at sensitive actions; avoid extending idle lifetime during checks |
| Service credential theft | Provider key or internal token leaks in source/logs | Secret-store reference only; least privilege and rotation; redact query-string credentials; outbound allowlist; no credentials in frontend, GitHub, telemetry or support exports |
| SQL injection or unsafe query construction | Attacker input changes query semantics | Parameterized SQL; allowlist dynamic identifiers; least-privilege DB role; migration/runtime role separation; injection regression tests |
| Admin abuse or compromise | Privileged operator changes customer policy or reads event data | Separate admin roles; step-up; purpose-bound support access; tamper-evident audit; approvals for high-impact changes; rollback and emergency disable |
| Event privacy breach | Fingerprint/IP history is retained or exposed beyond security purpose | Data inventory and classification; purpose limitation; access audit; retention/deletion/export rules; minimize fields; no unrelated profiling or model training |
| Denial of service/resource exhaustion | Attack drives provider cost, event floods or WebSocket queues | Admission limits before provider dispatch; concurrency/body caps; bounded queues; idempotency; quota/rate limits; load and abuse tests |
| Automation/model manipulation | Prompt injection or untrusted event text causes unsafe security action | AI Doctor may summarize/investigate only; deterministic rules decide access; sanitize and treat all retrieved/provider/user text as untrusted; tool permissions outside AI |

## Policy decision contract

The standalone decision API must return a bounded, authenticated, versioned result such as **allow**, **challenge**, **step-up**, **deny**, or **unknown/degraded**, with a stable reason code, policy version, observation time, expiry, and request correlation identifier. It must not return provider secrets, internal thresholds, raw fingerprints, or another tenant’s data.

- The consuming application remains responsible for authenticating and authorizing the user.
- A risk signal is not proof of identity.
- No result may be reused for a different tenant, application, user, action, or request.
- Replay protection and idempotency must be enforced server-side.
- Decision failure semantics must be explicit per protected action. Required high-risk verification fails closed; only an approved narrow fallback may apply to lower-risk actions.
- AI components may provide bounded analysis, but deterministic, versioned Sentinel policy is the authority.

## Data handling baseline

- Collect only fields needed for a named security decision and keep purpose, source, access, and retention metadata.
- Treat raw IP and device fingerprint material as sensitive personal/security data. Do not place either in general application logs or analytics.
- Keep provider keys server-side and remove credentials from request URLs before any logs or traces are written.
- Avoid storing complete vendor responses. Store a minimal normalized signal and event reason; retain raw IP/fingerprint only if an approved security purpose and retention rule require it.
- Define retention, deletion, export, access, and backup behavior before enabling customer event history.
- Do not use customer security events, fingerprints, or IP history for advertising, unrelated profiling, or AI training without a separate approved basis and explicit governance.

Exact retention durations, precise fingerprint fields, geography handling, customer consent text, and provider processing terms remain open decisions; no duration is invented in this document.

## Phase 1 exit criteria

Before implementation proceeds beyond isolated scaffolding, Founder review should confirm:

1. The standalone-first delivery order and product boundary.
2. The decision API’s caller identity, tenant/application binding, signed request/response and replay model.
3. Data-purpose and retention policy for IP, fingerprints, event history and backups.
4. Provider-outage behavior and user recovery/false-positive handling.
5. Super Admin role matrix, support-access constraints and approval thresholds.
6. Which risk checks are mandatory per action and what “fail closed” means for each.
7. The exact IP-API Pro subscription contract and approved secret-store reference, without disclosing the credential.

Before standalone pilot, independently test tenant isolation, forged/replayed requests, provider outage/false positives, authorization, revocation, data deletion, event audit integrity, secret redaction and restoration/rollback. Production and Digital Hanif website integration require separate acceptance gates.

## Out of scope for this phase

- Live provider calls, production credentials, infrastructure changes or enforcement.
- A browser-only claim of TPM/BIOS/firmware attestation.
- AI-controlled access decisions.
- Any claim that the current FCC deployment already implements Sentinel.
- Digital Hanif website integration before standalone completion.
