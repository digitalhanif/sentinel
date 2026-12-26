\set ON_ERROR_STOP on
-- Run as the disposable staging administrator. Pass four fresh UUIDs through
-- psql variables tenant, app, first and second. Run once with setup defined,
-- then run again after usage-concurrency.sh with setup omitted.
\if :{?setup}
BEGIN;
INSERT INTO sentinel.tenant(id,name) VALUES (:'tenant'::uuid,'Native usage concurrency fixture');
INSERT INTO sentinel.protected_application(tenant_id,id,name)
VALUES (:'tenant'::uuid, :'app'::uuid,'Concurrency fixture application');
INSERT INTO sentinel.subscription(tenant_id,plan_code,plan_version,status,starts_at,expires_at)
VALUES (:'tenant'::uuid,'essential',1,'active',now()-interval '1 day',now()+interval '1 day');
INSERT INTO sentinel.usage_period(tenant_id,month_start,checks_limit)
VALUES (:'tenant'::uuid,date_trunc('month',now() AT TIME ZONE 'UTC')::date,1);
COMMIT;
\else
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT EXISTS (
  SELECT 1 FROM sentinel.usage_period
  WHERE tenant_id=:'tenant'::uuid AND checks_limit=1 AND checks_used=1 AND checks_reserved=0
) AND (
  SELECT count(*)=1 AND count(*) FILTER (WHERE status='settled' AND units=1
    AND application_id=:'app'::uuid
    AND request_id IN (:'first'::uuid, :'second'::uuid))=1
  FROM sentinel.usage_request WHERE tenant_id=:'tenant'::uuid
) AS ledger_pass \gset
\if :ledger_pass
  \echo PASS: one settled request, one unit charged, zero units reserved
\else
  DO $$ BEGIN RAISE EXCEPTION 'Native usage ledger assertion failed'; END $$;
\endif
COMMIT;
\endif
