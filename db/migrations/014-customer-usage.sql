BEGIN;
CREATE ROLE sentinel_usage_portal NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA sentinel TO sentinel_usage_portal;
GRANT SELECT ON sentinel.membership TO sentinel_usage_owner;
CREATE POLICY usage_portal_membership ON sentinel.membership FOR SELECT TO sentinel_usage_owner
  USING (revoked_at IS NULL AND role IN ('owner','administrator'));
CREATE FUNCTION sentinel.customer_usage(t uuid, actor uuid)
RETURNS TABLE(plan_code text, status text, expires_at timestamptz, month_start date,
  checks_limit text, checks_used text, checks_reserved text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT s.plan_code,s.status,s.expires_at,u.month_start,
         u.checks_limit::text,u.checks_used::text,u.checks_reserved::text
  FROM sentinel.subscription s LEFT JOIN sentinel.usage_period u ON u.tenant_id=s.tenant_id
    AND u.month_start=date_trunc('month',statement_timestamp() AT TIME ZONE 'UTC')::date
  WHERE s.tenant_id=t AND EXISTS (
    SELECT 1 FROM sentinel.membership m WHERE m.tenant_id=t AND m.subject_id=actor
      AND m.revoked_at IS NULL AND m.role IN ('owner','administrator')
  )
$$;
GRANT CREATE ON SCHEMA sentinel TO sentinel_usage_owner;
ALTER FUNCTION sentinel.customer_usage(uuid,uuid) OWNER TO sentinel_usage_owner;
REVOKE CREATE ON SCHEMA sentinel FROM sentinel_usage_owner;
REVOKE ALL ON FUNCTION sentinel.customer_usage(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sentinel.customer_usage(uuid,uuid) TO sentinel_usage_portal;
COMMIT;
