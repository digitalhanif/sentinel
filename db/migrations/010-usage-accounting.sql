BEGIN;
-- Call through a trusted billing service with scoped database permissions.
CREATE FUNCTION sentinel.reserve_usage(t uuid,a uuid,r uuid,n bigint)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
  at_time timestamptz := statement_timestamp();
  month date := date_trunc('month',at_time AT TIME ZONE 'UTC')::date;
  prior sentinel.usage_request%ROWTYPE;
BEGIN
  IF t IS NULL OR a IS NULL OR r IS NULL OR n IS NULL OR n < 1 THEN RETURN 'denied'; END IF;
  -- Serialize all accounting changes for the tenant, including cross-month retries.
  PERFORM 1 FROM sentinel.subscription s WHERE s.tenant_id=t FOR UPDATE;
  IF NOT FOUND THEN RETURN 'denied'; END IF;
  SELECT * INTO prior FROM sentinel.usage_request q WHERE q.tenant_id=t AND q.request_id=r;
  IF FOUND THEN
    IF prior.application_id<>a OR prior.units<>n THEN RETURN 'conflict'; END IF;
    RETURN 'existing_' || prior.status;
  END IF;
  PERFORM 1 FROM sentinel.subscription s JOIN sentinel.protected_application p
    ON p.tenant_id=s.tenant_id AND p.id=a
    WHERE s.tenant_id=t AND s.status='active' AND s.starts_at<=at_time
    AND s.expires_at>at_time AND p.revoked_at IS NULL FOR SHARE OF p;
  IF NOT FOUND THEN RETURN 'denied'; END IF;
  UPDATE sentinel.usage_period u SET checks_reserved=u.checks_reserved+n
    WHERE u.tenant_id=t AND u.month_start=month
    AND n<=u.checks_limit-u.checks_used-u.checks_reserved;
  IF NOT FOUND THEN RETURN 'quota_unavailable'; END IF;
  INSERT INTO sentinel.usage_request(tenant_id,month_start,request_id,application_id,status,units)
    VALUES(t,month,r,a,'reserved',n);
  RETURN 'reserved';
END;
$$;
CREATE FUNCTION sentinel.finish_usage(t uuid,a uuid,r uuid,bill boolean)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
  prior sentinel.usage_request%ROWTYPE;
  target_status text;
BEGIN
  IF bill IS NULL THEN RETURN 'denied'; END IF;
  target_status := CASE WHEN bill THEN 'settled' ELSE 'released' END;
  PERFORM 1 FROM sentinel.subscription s WHERE s.tenant_id=t FOR UPDATE;
  IF NOT FOUND THEN RETURN 'denied'; END IF;
  SELECT * INTO prior FROM sentinel.usage_request q WHERE q.tenant_id=t AND q.request_id=r;
  IF NOT FOUND OR prior.application_id<>a THEN RETURN 'denied'; END IF;
  IF prior.status=target_status THEN RETURN 'existing_' || target_status; END IF;
  IF prior.status<>'reserved' THEN RETURN 'conflict'; END IF;
  UPDATE sentinel.usage_period u SET checks_reserved=u.checks_reserved-prior.units,
    checks_used=u.checks_used+CASE WHEN bill THEN prior.units ELSE 0 END
    WHERE u.tenant_id=t AND u.month_start=prior.month_start AND u.checks_reserved>=prior.units;
  IF NOT FOUND THEN RAISE EXCEPTION 'Usage reservation counters are inconsistent'; END IF;
  UPDATE sentinel.usage_request q SET status=target_status WHERE q.tenant_id=t AND q.request_id=r;
  RETURN target_status;
END;
$$;
REVOKE ALL ON FUNCTION sentinel.reserve_usage(uuid,uuid,uuid,bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION sentinel.finish_usage(uuid,uuid,uuid,boolean) FROM PUBLIC;
-- Only a new 'reserved' result permits dispatch. Existing results are for replay
-- reconciliation. Trusted ingress derives tenant and application from identity.
-- Runtime grants, usage-period provisioning and recovery require separate wiring.
COMMIT;
