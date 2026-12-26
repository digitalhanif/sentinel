# Usage accounting staging

Apply migrations 001 through 011 in order to a disposable PostgreSQL database using a migration principal capable of creating and assigning the NOLOGIN roles. Use separate private connections for provisioning and accounting. Restrict access to the authenticated backend over the approved WireGuard network. Leave the production and FCC databases outside this run.

| Item | Source or acceptance check | Status |
| --- | --- | --- |
| 1. Plan catalogue | Migration 009 records approved pricing and plan capacities. | Source saved |
| 2. Tenant ledger | Migration 009 has composite application and usage period references. | Source saved |
| 3. Quota reservation | Migration 010 locks the subscription and checks the remaining allowance. | Source saved |
| 4. Settlement | Migration 010 changes the reservation state and counters in the same transaction. | Source saved |
| 5. Runtime permissions | Migration 011 separates provisioning and accounting roles. | Source saved |
| 6. Monthly quota | Migration 011 opens the UTC period from the subscribed plan. | Source saved |
| 7. Database wiring | postgres-usage.ts calls the three SQL functions with bound parameters. | Adapter saved |
| 8. Provider dispatch | billable-check.ts dispatches only after a new reservation and preserves uncertain outcomes. | Service flow saved |
| 9. Analytics | usage-accounting.ts keeps authoritative totals separate from optional OpenSearch trends. | Adapter contract saved |
| 10. Staging acceptance | Run the checks below with the actual service roles and two database connections. | Embedded SQL checks passed; native concurrency pending |

## Acceptance

- As the accounting role, direct table access and quota provisioning must fail. As the provisioning role, reservation and settlement must fail. Unprivileged users must be unable to execute all three functions.
- Exercise the authenticated service with two synthetic tenants. A request for another tenant or application must be rejected before SQL dispatch. SQL functions receive scope from the trusted backend and the pooled role can service multiple tenants.
- Open the same active tenant's month twice. Confirm balances stay unchanged. A suspended or expired tenant and an Enterprise plan awaiting custom allocation must not open a quota.
- With one unit available, reserve separate one-unit requests simultaneously over two independent accounting connections. Exactly one may return reserved. Repeating the winning ID yields existing_reserved and exactly one provider dispatch.
- Settle the winning ID twice and confirm one charge. A subsequent conflicting release must return conflict. For a separate reservation, verify release restores capacity once.
- Simulate a timeout after provider submission. Verify the reservation remains held for reconciliation and a retry does not dispatch again. A durable recovery worker and provider receipts are required before production activation.
- Verify analytics with OpenSearch unavailable. PostgreSQL totals must remain authoritative and trends are unavailable.

Staging still needs real service identities and pools, application route integration, Enterprise custom allowance support, and reconciler wiring. The current calendar-month partition is UTC. Billing-cycle or proration changes require a product decision before billing activation.

## Recorded local acceptance

Migrations 001–011 and the transactional statements in db/verify/usage-acceptance.sql passed in a fresh local PGlite PostgreSQL instance. The runner submitted SQL directly and omitted psql client directives. This verifies the role checks and sequential accounting assertions in that script. The combined psql runner and simultaneous independent-connection test still require disposable native PostgreSQL staging. No production or VPS database was used.

## Continuation through 019

Use scopedCheck with identity-derived scope, postgresUsageStore and trusted server-selected units. The provider and billing contracts remain unselected. No public charging endpoint is enabled. Migration 011 already reads checks from a versioned plan. An approved custom Enterprise allocation can use a separate immutable plan version with a positive checks value. The default empty version stays closed. Existing months are never repriced by reopening. Cancellation, proration, refunds and overage decisions remain open.

Migration 019 provides a single scoped recovery call for the reconciler. It joins confirmed receipts before limiting work to 25, so older missing receipts cannot occupy the entire batch. The pending index supports scoped age ordering. Receipt keys bind all four request fields. The existing finish function serializes on subscription and updates the ledger atomically. Missing evidence stays held. Review query plans with a large unmatched backlog and measure per-tenant lock waits. No native performance claim is made. See [current gates](STAGING-ACCEPTANCE.md#administrator-checklist).

The [Batch 2 runbook](BATCH-2.md#founder-acceptance-sequence) covers the standalone PostgreSQL rehearsal, job configuration and restore check. The new provider and subscription contracts are described in [integration contracts](BATCH-2.md#integration-contracts).
