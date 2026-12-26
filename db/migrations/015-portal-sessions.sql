BEGIN;
CREATE TABLE sentinel.portal_session (
  token_digest text PRIMARY KEY CHECK (token_digest ~ '^[0-9a-f]{64}$'),
  tenant_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  epoch bigint NOT NULL CHECK (epoch > 0),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  FOREIGN KEY (tenant_id,subject_id) REFERENCES sentinel.membership(tenant_id,subject_id)
);
ALTER TABLE sentinel.portal_session ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.portal_session FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.portal_session FROM PUBLIC;
CREATE ROLE sentinel_portal_session_reader NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA sentinel TO sentinel_portal_session_reader;
GRANT SELECT ON sentinel.portal_session,sentinel.subject_access TO sentinel_usage_owner;
CREATE POLICY portal_session_lookup ON sentinel.portal_session FOR SELECT TO sentinel_usage_owner USING (true);
CREATE POLICY portal_session_epoch ON sentinel.subject_access FOR SELECT TO sentinel_usage_owner USING (true);
CREATE FUNCTION sentinel.authenticate_portal_session(digest text)
RETURNS TABLE(tenant_id uuid,subject_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT s.tenant_id,s.subject_id
  FROM sentinel.portal_session s JOIN sentinel.subject_access a USING (tenant_id,subject_id)
  JOIN sentinel.membership m USING (tenant_id,subject_id)
  WHERE s.token_digest=digest AND s.revoked_at IS NULL AND s.expires_at>statement_timestamp()
    AND a.epoch=s.epoch AND NOT a.suspended AND m.revoked_at IS NULL
$$;
GRANT CREATE ON SCHEMA sentinel TO sentinel_usage_owner;
ALTER FUNCTION sentinel.authenticate_portal_session(text) OWNER TO sentinel_usage_owner;
REVOKE CREATE ON SCHEMA sentinel FROM sentinel_usage_owner;
REVOKE ALL ON FUNCTION sentinel.authenticate_portal_session(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sentinel.authenticate_portal_session(text) TO sentinel_portal_session_reader;
COMMIT;
