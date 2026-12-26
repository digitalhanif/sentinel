# Sentinel

Sentinel is Digital Hanif's planned paid security service. The Digital Hanif Super Admin governs the product, while customers manage purchased Sentinel services and protected applications from the Digital Hanif user dashboard.

Read the [Sentinel product scope](docs/PRODUCT-SCOPE.md) and [Phase 1 threat model](docs/THREAT-MODEL.md) for product boundaries, Super Admin responsibilities, security risks, privacy controls and delivery gates.

The technology baseline aligns with DigitalHanif.com Dashboard V1 and the recovered Sentinel P0 architecture: Next.js, React, TypeScript, Node.js, PostgreSQL, Valkey, OpenSearch, authenticated WebSockets, Caddy, private WireGuard routes, nftables and server-verified Cloudflare Turnstile. FingerprintJS v5+, Authelia, n8n, YubiKey/FIDO2-WebAuthn and TPM 2.0 are recorded as approved or proposed components; integration, compatibility and deployment remain pending verification. The Founder reports an existing paid IP-API.com subscription for server-side IP risk enrichment; its credential, plan limits and live integration remain unverified. No additional mandatory paid API is approved. See the product scope for component status and integration gates.

Delivery order is locked: complete and independently security-accept the standalone Sentinel product first; integrate it into Digital Hanif website account flows only afterward. Sentinel integrations, pricing, service availability and production enforcement are not yet verified or announced.
Run `npm test` for the offline suite. See [current acceptance and recovery gates](docs/STAGING-ACCEPTANCE.md#administrator-checklist) before staging.
