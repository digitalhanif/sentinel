BEGIN;
CREATE INDEX portal_session_expiration ON sentinel.portal_session(expires_at,token_digest);
GRANT UPDATE(revoked_at), DELETE ON sentinel.portal_session TO sentinel_usage_owner;
CREATE POLICY portal_logout ON sentinel.portal_session FOR UPDATE TO sentinel_usage_owner
  USING (revoked_at IS NULL) WITH CHECK (revoked_at IS NOT NULL);
CREATE POLICY portal_expired_sessions ON sentinel.portal_session FOR DELETE TO sentinel_usage_owner
  USING (expires_at <= statement_timestamp());

CREATE FUNCTION sentinel.end_portal_session(p_digest text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  UPDATE sentinel.portal_session SET revoked_at=statement_timestamp()
  WHERE token_digest=p_digest AND revoked_at IS NULL
$$;

CREATE FUNCTION sentinel.prune_portal_sessions(p_limit integer)
RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  WITH expired AS (
    SELECT token_digest FROM sentinel.portal_session WHERE expires_at<=statement_timestamp()
    ORDER BY expires_at,token_digest
    LIMIT CASE WHEN p_limit BETWEEN 1 AND 500 THEN p_limit ELSE 0 END
  ), removed AS (
    DELETE FROM sentinel.portal_session s USING expired e
    WHERE s.token_digest=e.token_digest AND s.expires_at<=statement_timestamp() RETURNING 1
  ) SELECT count(*) FROM removed
$$;

-- Recheck access and read the matching subscription in a single statement snapshot.
CREATE FUNCTION sentinel.portal_usage(p_digest text, t uuid, actor uuid)
RETURNS TABLE(plan_code text,status text,expires_at timestamptz,month_start date,
  checks_limit text,checks_used text,checks_reserved text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT u.plan_code, CASE WHEN u.status='active' AND u.expires_at<=statement_timestamp()
    THEN 'expired' WHEN u.status='active' AND s.starts_at>statement_timestamp()
    THEN 'pending' ELSE u.status END, u.expires_at,u.month_start,u.checks_limit,u.checks_used,u.checks_reserved
  FROM sentinel.authenticate_portal_session(p_digest) a
  JOIN sentinel.subscription s ON s.tenant_id=a.tenant_id
  CROSS JOIN LATERAL sentinel.customer_usage(a.tenant_id,a.subject_id) u
  WHERE a.tenant_id=t AND a.subject_id=actor
$$;
GRANT CREATE ON SCHEMA sentinel TO sentinel_usage_owner;
ALTER FUNCTION sentinel.end_portal_session(text) OWNER TO sentinel_usage_owner;
ALTER FUNCTION sentinel.prune_portal_sessions(integer) OWNER TO sentinel_usage_owner;
ALTER FUNCTION sentinel.portal_usage(text,uuid,uuid) OWNER TO sentinel_usage_owner;
REVOKE CREATE ON SCHEMA sentinel FROM sentinel_usage_owner;
REVOKE ALL ON FUNCTION sentinel.end_portal_session(text),sentinel.prune_portal_sessions(integer),
  sentinel.portal_usage(text,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sentinel.end_portal_session(text) TO sentinel_portal_login;
GRANT EXECUTE ON FUNCTION sentinel.prune_portal_sessions(integer) TO sentinel_portal_login_cleanup;
REVOKE EXECUTE ON FUNCTION sentinel.customer_usage(uuid,uuid) FROM sentinel_usage_portal;
GRANT EXECUTE ON FUNCTION sentinel.portal_usage(text,uuid,uuid) TO sentinel_usage_portal;
COMMIT;
