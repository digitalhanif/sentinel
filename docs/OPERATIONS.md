# Portal operations and acceptance

Repository procedure only. Staging and production remain on HOLD. No scheduler, SDK or billing integration is enabled by these files.

## Monitoring contract

Record a release ID, environment, event time and one of a fixed set of service, route and outcome labels. Store restricted audit records separately from aggregate health metrics. Do not retain request URLs, query strings, cookies, browser identifiers, credential IDs, assertion bodies, OIDC claims, user names, database endpoints or tenant and application IDs in monitoring. Never attach authentication traces, screenshots, dumps or environment files to acceptance reports.

| Signal | Proposed initial trigger | Operator action |
| --- | --- | --- |
| Service readiness | Repeated restart, missing private socket or unexpected response on two consecutive checks | Stop rollout. Check role grants, TLS, discovery, dependency readiness, socket ownership and proxy routing. |
| Portal API | Any unauthenticated success, cross-tenant response or accepted revoked session | Immediately isolate the candidate through the authorized incident process. Preserve minimal evidence and investigate before resuming. |
| Availability | 5xx above 1% in five minutes over at least 100 requests, or three consecutive failed synthetic checks | Compare pool waits, connection failures, discovery latency and CPU with baseline. Separate normal 401/403 results. |
| Latency and capacity | Sustained p95 above twice the approved baseline or growing queue and RSS over three intervals | Pause rollout and inspect database contention and worker saturation. Do not raise pool limits without capacity review. |
| Jobs | Nonzero exit, invalid report, recovery mismatch, missing success for 12 minutes or three consecutive full batches | Check lock ownership, job role, connectivity, timeouts, oldest backlog age and receipts. Escalate unresolved discrepancies to accounting operations. |

These thresholds are proposed for a five-minute schedule. Calibrate with representative authorized traffic. The synthetic benchmark does not define an SLO. Use existing infrastructure monitors, separate from customer realtime delivery. No new external monitoring service is required.

## Scheduler runbook

1. Review db/jobs/crontab.example in a disposable runner. Use Bash, psql, flock and GNU timeout. Configure one protected service file per restricted login, with explicit approved database, verified TLS and absolute paths. Use separate private lock directories, one recovery lock per approved tenant/application pair. Replace both UUID placeholders and lock names. Avoid putting secrets in cron. Run as the assigned unprivileged user.
2. Run db/jobs/observe.sh under the same lock as scheduled execution. The wrapper bounds total runtime at 30 seconds with five seconds for termination. SQL retains transaction, statement and lock deadlines. Failed connections and raw diagnostic text are excluded from reports. Check private database and service logs under approved access if diagnosis is required.
3. Collect the wrapper JSON and scheduler exit code together with start/end time. Use an opaque inventory key outside the payload for each job instance. Only exit zero plus status ok or full advances last success. Cleanup reports handoffs and sessions, each capped at 250. Recovery reports reviewed and closed, each capped at 25. A full batch may indicate more work. A lock conflict produces no wrapper report and must not advance last success. Alert separately on repeated overlap.
4. Zero reviewed receipts does not establish zero outstanding reservations. Independently monitor the age and volume of held reservations through approved accounting views. On mismatch, preserve the ledger and investigate verified receipts before a bounded replay. Never infer a refund, release or charge from age alone. The observer cannot undo a transaction already committed.
5. Exercise a stopped scheduler, lock overlap, bad service profile, missing reports and restoration in an isolated rehearsal. Verify stale alerts and recovery notifications. Confirm the intended operator receives them before enabling jobs anywhere.

## Deployment and recovery

- Follow [Batch 2 backup and deployment controls](BATCH-2.md#founder-acceptance-sequence) and the [staging checklist](STAGING-ACCEPTANCE.md#administrator-checklist). Pin build, dependencies, configuration references, job command, grants, deployed SHA and schema ledger. Record the approved recovery time and data-loss objectives. Test a separately protected backup in an isolated target including role definitions and ledger comparisons.
- No migration changes in Batch 3. Never replay the disposable runner against another database. Compare role privileges, revocation epochs, session rejection and settled, held and released totals before and after the rehearsal. Prevent restored sessions and stale jobs from serving live traffic. Keep outbound delivery and charging disabled on restore targets.
- Require explicit release authorization. Verify the approved proxy and private socket, expected API 401, real authorized sign-in and MFA, usage visibility for both tenants, independent lifecycle denials, sign-out, restricted peer reachability and unrelated service health. Record only sanitized outcomes.
- If checks fail, pause affected jobs, drain candidate requests and restore the previously deployed compatible artifact and configuration. Use the actual pinned deployment as the rollback target. ca420de is a development reference only. Revert job templates with the build and confirm one scheduler instance per scope. Preserve current usage and revocations. Do not roll back the database for an application-only failure. If data recovery is necessary, require an independently authorized recovery plan and reconcile all events since the restore point before reopening.
