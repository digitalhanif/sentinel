# S01 — IP intelligence adapter

Status: ready for QASU implementation in the isolated lab.

Implement a TypeScript server-only adapter with an injected HTTP transport and secret-reference resolver. Use the IP-API Pro HTTPS endpoint with explicit response fields status, query, proxy, hosting, countryCode and as. Accept validated public IPv4/IPv6 addresses only and reject private/reserved addresses, hostnames and malformed input. Never trust forwarded headers here: the caller supplies a verified client IP from the separately implemented ingress boundary.

Return a typed result with observed time, normalized signals and explicit unavailable/invalid states. Missing or malformed fields must not become a negative risk signal. Use finite deadlines, bounded response sizes, strict schema checks, no redirects, and no credential-bearing URL or raw provider payload in logs or thrown errors. The adapter does not make access decisions. The policy engine will consume its result. Keep the provider replaceable.

Deliver source files, offline fixture tests for success, malformed response, IP mismatch, timeout, rate limit, HTTP failure, invalid input, secret redaction and redirect rejection, plus a short integration note. Use synthetic data and injected mock transport exclusively. No live provider call, infrastructure access, credentials or production changes. Return source and test results for Codex review before integration.

References: ../THREAT-MODEL.md and ../PRODUCT-SCOPE.md. 
