BEGIN;
CREATE ROLE sentinel_usage_owner NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE sentinel_usage_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE sentinel_usage_provisioner NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA sentinel TO sentinel_usage_owner, sentinel_usage_runtime, sentinel_usage_provisioner;
GRANT SELECT ON sentinel.subscription, sentinel.protected_application, sentinel.plan_version,
  sentinel.usage_period, sentinel.usage_request TO sentinel_usage_owner;
-- PostgreSQL row locking requires UPDATE privilege on at least one column.
GRANT UPDATE (tenant_id) ON sentinel.subscription, sentinel.protected_application TO sentinel_usage_owner;
GRANT INSERT (tenant_id,month_start,checks_limit),
  UPDATE (checks_used,checks_reserved) ON sentinel.usage_period TO sentinel_usage_owner;
GRANT INSERT ON sentinel.usage_request TO sentinel_usage_owner;
GRANT UPDATE (status) ON sentinel.usage_request TO sentinel_usage_owner;
CREATE POLICY usage_subscription_read ON sentinel.subscription FOR SELECT TO sentinel_usage_owner USING (true);
CREATE POLICY usage_application_read ON sentinel.protected_application FOR SELECT TO sentinel_usage_owner USING (true);
-- Make rows visible to locking SELECTs while rejecting actual row updates.
CREATE POLICY usage_subscription_lock ON sentinel.subscription FOR UPDATE TO sentinel_usage_owner USING (true) WITH CHECK (false);
CREATE POLICY usage_application_lock ON sentinel.protected_application FOR UPDATE TO sentinel_usage_owner USING (true) WITH CHECK (false);
CREATE POLICY usage_plan_read ON sentinel.plan_version FOR SELECT TO sentinel_usage_owner USING (true);
CREATE POLICY usage_period_read ON sentinel.usage_period FOR SELECT TO sentinel_usage_owner USING (true);
CREATE POLICY usage_period_insert ON sentinel.usage_period FOR INSERT TO sentinel_usage_owner WITH CHECK (true);
CREATE POLICY usage_period_update ON sentinel.usage_period FOR UPDATE TO sentinel_usage_owner USING (true) WITH CHECK (true);
CREATE POLICY usage_request_read ON sentinel.usage_request FOR SELECT TO sentinel_usage_owner USING (true);
CREATE POLICY usage_request_insert ON sentinel.usage_request FOR INSERT TO sentinel_usage_owner WITH CHECK (true);
CREATE POLICY usage_request_update ON sentinel.usage_request FOR UPDATE TO sentinel_usage_owner USING (true) WITH CHECK (true);

CREATE FUNCTION sentinel.open_usage_month(t uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  at_time timestamptz := statement_timestamp();
  month date := date_trunc('month',at_time AT TIME ZONE 'UTC')::date;
  quota_text text;
BEGIN
  SELECT p.limits->>'checks' INTO quota_text
  FROM sentinel.subscription s JOIN sentinel.plan_version p
    ON p.plan_code=s.plan_code AND p.version=s.plan_version
  WHERE s.tenant_id=t AND s.status='active' AND s.starts_at<=at_time AND s.expires_at>at_time
  FOR UPDATE OF s;
  IF quota_text IS NULL OR quota_text !~ '^[1-9][0-9]{0,14}$' THEN RETURN false; END IF;
  INSERT INTO sentinel.usage_period(tenant_id,month_start,checks_limit)
    VALUES(t,month,quota_text::bigint)
    ON CONFLICT(tenant_id,month_start) DO NOTHING;
  RETURN true;
END;
$$;

-- Ownership transfer requires CREATE temporarily. The owner cannot log in.
GRANT CREATE ON SCHEMA sentinel TO sentinel_usage_owner;
ALTER FUNCTION sentinel.open_usage_month(uuid) OWNER TO sentinel_usage_owner;
ALTER FUNCTION sentinel.reserve_usage(uuid,uuid,uuid,bigint) OWNER TO sentinel_usage_owner;
ALTER FUNCTION sentinel.finish_usage(uuid,uuid,uuid,boolean) OWNER TO sentinel_usage_owner;
REVOKE CREATE ON SCHEMA sentinel FROM sentinel_usage_owner;
ALTER FUNCTION sentinel.reserve_usage(uuid,uuid,uuid,bigint) SECURITY DEFINER;
ALTER FUNCTION sentinel.finish_usage(uuid,uuid,uuid,boolean) SECURITY DEFINER;
REVOKE ALL ON FUNCTION sentinel.open_usage_month(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sentinel.open_usage_month(uuid) TO sentinel_usage_provisioner;
GRANT EXECUTE ON FUNCTION sentinel.reserve_usage(uuid,uuid,uuid,bigint),
  sentinel.finish_usage(uuid,uuid,uuid,boolean) TO sentinel_usage_runtime;
-- Only private service logins may receive these roles. Runtime callers derive
-- tenant and application from authenticated context before invoking functions.
COMMIT;
