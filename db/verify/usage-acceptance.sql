\set ON_ERROR_STOP on
-- Disposable staging only. Apply migrations through 011 first.
-- Run as staging administrator capable of SET ROLE and fixture insertion.
BEGIN;
INSERT INTO sentinel.tenant (id,name)
VALUES ('00000000-0000-4000-8000-000000000101','Usage acceptance fixture');
INSERT INTO sentinel.protected_application (tenant_id,id,name)
VALUES ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102','Usage fixture app');
INSERT INTO sentinel.subscription (tenant_id,plan_code,plan_version,status,starts_at,expires_at)
VALUES ('00000000-0000-4000-8000-000000000101','essential',1,'active',now()-interval '1 day',now()+interval '1 day');

INSERT INTO sentinel.tenant(id,name) VALUES ('00000000-0000-4000-8000-000000000201','Other tenant');
INSERT INTO sentinel.protected_application(tenant_id,id,name)
VALUES ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000202','Other application');

SET LOCAL ROLE sentinel_usage_provisioner;
DO $$
DECLARE t constant uuid := '00000000-0000-4000-8000-000000000101';
BEGIN
  IF NOT sentinel.open_usage_month(t) OR NOT sentinel.open_usage_month(t) THEN
    RAISE EXCEPTION 'Quota provisioning or repeat failed';
  END IF;
  IF has_function_privilege(current_user,'sentinel.reserve_usage(uuid,uuid,uuid,bigint)','EXECUTE') THEN
    RAISE EXCEPTION 'Provisioner can reserve usage';
  END IF;
END;
$$;
RESET ROLE;
UPDATE sentinel.usage_period SET checks_limit=1
WHERE tenant_id='00000000-0000-4000-8000-000000000101';

SET LOCAL ROLE sentinel_usage_runtime;
DO $$
DECLARE
  t constant uuid := '00000000-0000-4000-8000-000000000101';
  a constant uuid := '00000000-0000-4000-8000-000000000102';
  r constant uuid := '00000000-0000-4000-8000-000000000103';
  s constant uuid := '00000000-0000-4000-8000-000000000104';
BEGIN
  IF has_function_privilege(current_user,'sentinel.open_usage_month(uuid)','EXECUTE')
    OR has_table_privilege(current_user,'sentinel.usage_period','SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'Excess accounting privileges';
  END IF;
  IF sentinel.reserve_usage(t,'00000000-0000-4000-8000-000000000202',r,1) IS DISTINCT FROM 'denied'
    THEN RAISE EXCEPTION 'Foreign application admitted'; END IF;
  IF sentinel.reserve_usage(t,a,r,1) IS DISTINCT FROM 'reserved'
    OR sentinel.reserve_usage(t,a,r,1) IS DISTINCT FROM 'existing_reserved'
    OR sentinel.reserve_usage(t,a,r,2) IS DISTINCT FROM 'conflict'
    OR sentinel.reserve_usage(t,a,s,1) IS DISTINCT FROM 'quota_unavailable' THEN
    RAISE EXCEPTION 'Reservation, replay, conflict or quota check failed';
  END IF;
  IF sentinel.finish_usage(t,'00000000-0000-4000-8000-000000000202',r,true) IS DISTINCT FROM 'denied'
    THEN RAISE EXCEPTION 'Foreign application settlement'; END IF;
  IF sentinel.finish_usage(t,a,r,false) IS DISTINCT FROM 'released'
    OR sentinel.finish_usage(t,a,r,false) IS DISTINCT FROM 'existing_released'
    OR sentinel.reserve_usage(t,a,s,1) IS DISTINCT FROM 'reserved' THEN
    RAISE EXCEPTION 'Release or quota recovery failed';
  END IF;
  IF sentinel.finish_usage(t,a,s,true) IS DISTINCT FROM 'settled'
    OR sentinel.finish_usage(t,a,s,true) IS DISTINCT FROM 'existing_settled'
    OR sentinel.finish_usage(t,a,s,false) IS DISTINCT FROM 'conflict' THEN
    RAISE EXCEPTION 'Settlement or replay check failed';
  END IF;
END;
$$;
RESET ROLE;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM sentinel.usage_period WHERE tenant_id='00000000-0000-4000-8000-000000000101'
    AND checks_used=1 AND checks_reserved=0
  ) THEN RAISE EXCEPTION 'Final counters do not match expected usage'; END IF;
END;
$$;
ROLLBACK;
\echo Usage acceptance checks passed
