BEGIN;

-- Values containing IP or fingerprint material are encrypted by the trusted
-- ingestion service. The encryption key remains outside PostgreSQL.
CREATE TABLE sentinel.security_evidence (
  tenant_id uuid NOT NULL,
  event_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN (
    'ip_address','browser_fingerprint','device_identity','firmware_attestation',
    'network_classification','session','authentication','challenge',
    'rate_limit','revocation','policy_evaluation','provider_health'
  )),
  encrypted_payload bytea NOT NULL CHECK (octet_length(encrypted_payload) > 0),
  key_version text NOT NULL CHECK (length(key_version) BETWEEN 1 AND 128),
  observed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,event_id)
    REFERENCES sentinel.security_event(tenant_id,id),
  CHECK (expires_at > observed_at)
);
CREATE INDEX evidence_expiration ON sentinel.security_evidence(expires_at);
ALTER TABLE sentinel.security_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.security_evidence FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.security_evidence FROM PUBLIC;

-- Dedicated non-owner read role. The trusted backend must bind the verified
-- subject transaction-locally on the same pooled connection. No public SQL access.
CREATE ROLE sentinel_reader NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA sentinel TO sentinel_reader;
GRANT SELECT ON sentinel.membership, sentinel.tenant,
  sentinel.protected_application, sentinel.policy_version,
  sentinel.security_event TO sentinel_reader;

CREATE POLICY membership_self ON sentinel.membership
  FOR SELECT TO sentinel_reader
  USING (subject_id::text = current_setting('sentinel.subject_id',true)
         AND revoked_at IS NULL);
CREATE POLICY tenant_member ON sentinel.tenant
  FOR SELECT TO sentinel_reader
  USING (EXISTS (SELECT 1 FROM sentinel.membership m WHERE m.tenant_id = tenant.id));
CREATE POLICY application_member ON sentinel.protected_application
  FOR SELECT TO sentinel_reader
  USING (EXISTS (SELECT 1 FROM sentinel.membership m
                 WHERE m.tenant_id = protected_application.tenant_id));
CREATE POLICY policy_member ON sentinel.policy_version
  FOR SELECT TO sentinel_reader
  USING (EXISTS (SELECT 1 FROM sentinel.membership m
                 WHERE m.tenant_id = policy_version.tenant_id));
CREATE POLICY event_member ON sentinel.security_event
  FOR SELECT TO sentinel_reader
  USING (EXISTS (SELECT 1 FROM sentinel.membership m
                 WHERE m.tenant_id = security_event.tenant_id));

-- Raw evidence has no reader grant. Dedicated audited evidence access and
-- ingestion roles require an authenticated service contract before activation.
COMMIT;
