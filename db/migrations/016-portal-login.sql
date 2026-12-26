BEGIN;
CREATE ROLE sentinel_portal_login NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA sentinel TO sentinel_portal_login;
CREATE TABLE sentinel.portal_identity (
  issuer text NOT NULL, provider_subject text NOT NULL,
  tenant_id uuid NOT NULL, subject_id uuid NOT NULL,
  PRIMARY KEY (issuer,provider_subject),
  FOREIGN KEY (tenant_id,subject_id) REFERENCES sentinel.membership(tenant_id,subject_id)
);
CREATE TABLE sentinel.portal_login_transaction (
  state text PRIMARY KEY CHECK (state ~ '^[A-Za-z0-9_-]{43}$'),
  nonce text NOT NULL CHECK (nonce ~ '^[A-Za-z0-9_-]{43}$'),
  verifier text NOT NULL CHECK (verifier ~ '^[A-Za-z0-9_-]{43}$'),
  browser_binding text NOT NULL CHECK (browser_binding ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL
);
CREATE INDEX portal_login_expiration ON sentinel.portal_login_transaction(expires_at);
ALTER TABLE sentinel.portal_identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.portal_identity FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.portal_login_transaction ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.portal_login_transaction FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.portal_identity,sentinel.portal_login_transaction FROM PUBLIC;
GRANT SELECT,INSERT,DELETE ON sentinel.portal_login_transaction TO sentinel_portal_login;
CREATE POLICY portal_transaction_read ON sentinel.portal_login_transaction FOR SELECT TO sentinel_portal_login USING (true);
CREATE POLICY portal_transaction_create ON sentinel.portal_login_transaction FOR INSERT TO sentinel_portal_login WITH CHECK (
  expires_at > statement_timestamp() AND expires_at <= statement_timestamp()+interval '5 minutes'
);
CREATE POLICY portal_transaction_consume ON sentinel.portal_login_transaction FOR DELETE TO sentinel_portal_login USING (true);

GRANT SELECT ON sentinel.portal_identity TO sentinel_usage_owner;
CREATE POLICY portal_identity_lookup ON sentinel.portal_identity FOR SELECT TO sentinel_usage_owner USING (true);
GRANT INSERT ON sentinel.portal_session TO sentinel_usage_owner;
CREATE POLICY portal_session_issue ON sentinel.portal_session FOR INSERT TO sentinel_usage_owner WITH CHECK (true);

CREATE FUNCTION sentinel.issue_portal_session(p_issuer text,p_subject text,p_digest text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  WITH issued AS (
    INSERT INTO sentinel.portal_session(token_digest,tenant_id,subject_id,epoch,expires_at)
    SELECT p_digest,i.tenant_id,i.subject_id,a.epoch,statement_timestamp()+interval '1 hour'
    FROM sentinel.portal_identity i
    JOIN sentinel.subject_access a USING (tenant_id,subject_id)
    JOIN sentinel.membership m USING (tenant_id,subject_id)
    WHERE i.issuer=p_issuer AND i.provider_subject=p_subject
      AND NOT a.suspended AND m.revoked_at IS NULL
      AND m.role IN ('owner','administrator')
    ON CONFLICT DO NOTHING RETURNING token_digest
  ) SELECT EXISTS(SELECT 1 FROM issued)
$$;
GRANT CREATE ON SCHEMA sentinel TO sentinel_usage_owner;
ALTER FUNCTION sentinel.issue_portal_session(text,text,text) OWNER TO sentinel_usage_owner;
REVOKE CREATE ON SCHEMA sentinel FROM sentinel_usage_owner;
REVOKE ALL ON FUNCTION sentinel.issue_portal_session(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sentinel.issue_portal_session(text,text,text) TO sentinel_portal_login;
COMMIT;
),
  expires_at timestamptz NOT NULL
);
CREATE INDEX portal_login_expiration ON sentinel.portal_login_transaction(expires_at);
ALTER TABLE sentinel.portal_identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.portal_identity FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.portal_login_transaction ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.portal_login_transaction FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.portal_identity,sentinel.portal_login_transaction FROM PUBLIC;
GRANT SELECT,INSERT,DELETE ON sentinel.portal_login_transaction TO sentinel_portal_login;
CREATE POLICY portal_transaction_read ON sentinel.portal_login_transaction FOR SELECT TO sentinel_portal_login USING (true);
CREATE POLICY portal_transaction_create ON sentinel.portal_login_transaction FOR INSERT TO sentinel_portal_login WITH CHECK (
  expires_at > statement_timestamp() AND expires_at <= statement_timestamp()+interval '5 minutes'
);
CREATE POLICY portal_transaction_consume ON sentinel.portal_login_transaction FOR DELETE TO sentinel_portal_login USING (true);

GRANT SELECT ON sentinel.portal_identity TO sentinel_usage_owner;
CREATE POLICY portal_identity_lookup ON sentinel.portal_identity FOR SELECT TO sentinel_usage_owner USING (true);
GRANT INSERT ON sentinel.portal_session TO sentinel_usage_owner;
CREATE POLICY portal_session_issue ON sentinel.portal_session FOR INSERT TO sentinel_usage_owner WITH CHECK (true);

CREATE FUNCTION sentinel.issue_portal_session(p_issuer text,p_subject text,p_digest text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
  WITH issued AS (
    INSERT INTO sentinel.portal_session(token_digest,tenant_id,subject_id,epoch,expires_at)
    SELECT p_digest,i.tenant_id,i.subject_id,a.epoch,statement_timestamp()+interval '1 hour'
    FROM sentinel.portal_identity i
    JOIN sentinel.subject_access a USING (tenant_id,subject_id)
    JOIN sentinel.membership m USING (tenant_id,subject_id)
    WHERE i.issuer=p_issuer AND i.provider_subject=p_subject
      AND NOT a.suspended AND m.revoked_at IS NULL
      AND m.role IN ('owner','administrator')
    ON CONFLICT DO NOTHING RETURNING token_digest
  ) SELECT EXISTS(SELECT 1 FROM issued)
$$;
GRANT CREATE ON SCHEMA sentinel TO sentinel_usage_owner;
ALTER FUNCTION sentinel.issue_portal_session(text,text,text) OWNER TO sentinel_usage_owner;
REVOKE CREATE ON SCHEMA sentinel FROM sentinel_usage_owner;
REVOKE ALL ON FUNCTION sentinel.issue_portal_session(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sentinel.issue_portal_session(text,text,text) TO sentinel_portal_login;
COMMIT;
