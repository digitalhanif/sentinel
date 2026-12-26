BEGIN;
CREATE ROLE sentinel_portal_login_cleanup NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA sentinel TO sentinel_portal_login_cleanup;
GRANT SELECT, DELETE ON sentinel.portal_login_transaction TO sentinel_usage_owner;
CREATE POLICY portal_expired_lookup ON sentinel.portal_login_transaction FOR SELECT TO sentinel_usage_owner
  USING (expires_at <= statement_timestamp());
CREATE POLICY portal_expired_delete ON sentinel.portal_login_transaction FOR DELETE TO sentinel_usage_owner
  USING (expires_at <= statement_timestamp());
CREATE FUNCTION sentinel.prune_portal_logins(p_limit integer)
RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  WITH selected AS (
    SELECT state FROM sentinel.portal_login_transaction
    WHERE expires_at <= statement_timestamp()
    ORDER BY expires_at,state
    LIMIT CASE WHEN p_limit BETWEEN 1 AND 500 THEN p_limit ELSE 0 END
  ), deleted AS (
    DELETE FROM sentinel.portal_login_transaction tx USING selected
    WHERE tx.state=selected.state AND tx.expires_at<=statement_timestamp()
    RETURNING tx.state
  ) SELECT count(*) FROM deleted
$$;
GRANT CREATE ON SCHEMA sentinel TO sentinel_usage_owner;
ALTER FUNCTION sentinel.prune_portal_logins(integer) OWNER TO sentinel_usage_owner;
REVOKE CREATE ON SCHEMA sentinel FROM sentinel_usage_owner;
REVOKE ALL ON FUNCTION sentinel.prune_portal_logins(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sentinel.prune_portal_logins(integer) TO sentinel_portal_login_cleanup;
COMMIT;
