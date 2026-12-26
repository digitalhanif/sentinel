\set ON_ERROR_STOP on
BEGIN;
\set t '00000000-0000-4000-8000-000000000221'
\set a '00000000-0000-4000-8000-000000000222'
INSERT INTO sentinel.tenant(id,name) VALUES (:'t','recovery fixture');
INSERT INTO sentinel.protected_application(tenant_id,id,name) VALUES (:'t',:'a','fixture');
INSERT INTO sentinel.plan_version(plan_code,version,limits) VALUES ('enterprise',222,'{"checks":3}');
INSERT INTO sentinel.subscription VALUES (:'t','enterprise',222,'active',now()-interval '1 hour',now()+interval '1 hour');
SET LOCAL ROLE sentinel_usage_provisioner;
SELECT sentinel.open_usage_month(:'t');
RESET ROLE;
SET LOCAL ROLE sentinel_usage_runtime;
SELECT sentinel.reserve_usage(:'t',:'a',gen_random_uuid(),1) FROM generate_series(1,3);
RESET ROLE;
UPDATE sentinel.usage_request SET reserved_at=now()-interval '10 minutes' WHERE tenant_id=:'t';
INSERT INTO sentinel.usage_provider_receipt(tenant_id,application_id,request_id,units,outcome)
 SELECT tenant_id,application_id,request_id,units,CASE WHEN row_number() OVER (ORDER BY request_id)=2
   THEN 'billable' ELSE 'not_billable' END
 FROM sentinel.usage_request WHERE tenant_id=:'t' ORDER BY request_id OFFSET 1;
SET LOCAL ROLE sentinel_usage_reconciler;
SELECT * FROM sentinel.recover_usage(:'t',:'a',1);
SELECT * FROM sentinel.recover_usage(:'t',:'a',25);
SELECT * FROM sentinel.recover_usage(:'t',:'a',25);
RESET ROLE;
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM sentinel.usage_period WHERE tenant_id='00000000-0000-4000-8000-000000000221'
   AND checks_limit=3 AND checks_used=1 AND checks_reserved=1)
 THEN RAISE EXCEPTION 'Recovery ledger mismatch'; END IF;
END $$;
ROLLBACK;
