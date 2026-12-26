# Portal sign-in batch

| Item | Delivered |
| --- | --- |
| 1 | Reviewed existing OIDC transaction, session schema and HTTP listener contracts. |
| 2 | Added explicit issuer/subject account mapping with membership foreign key. |
| 3 | Added expiring PostgreSQL OIDC transaction storage and a restricted login role. |
| 4 | Implemented atomic state consumption with hashed browser binding. |
| 5 | Added mapped session issuance tied to the current subject revocation epoch. |
| 6 | Connected login initiation to the existing PKCE and OIDC client interfaces. |
| 7 | Connected callback verification, MFA requirement, session cookie and usage redirect. |
| 8 | Wired auth routes into the standalone socket listener and preserved separate Set-Cookie fields. |
| 9 | Ran database and route integration locally and corrected the binding digest constraint. |
| 10 | Recorded acceptance and remaining live integration work. |

Local embedded PostgreSQL (PGlite) applied migrations 001–016. The fixture used the real login and usage handlers, role switching and an injected OIDC client. It verified login initiation, rejection without the original browser binding, one-time callback use, authenticated usage access and denial after epoch revocation. Existing quota and tenant access assertions also passed.

Live work remains: maintained OIDC client implementation and verified Authelia issuer/callback configuration, authorized identity enrollment, scheduled cleanup of expired login transactions, native socket and Caddy verification, service pools, and native PostgreSQL concurrency acceptance. The fixture did not contact Authelia or deploy to a VPS.
