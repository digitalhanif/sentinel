-- Execute under a dedicated migration owner. Runtime role grants are a separate migration.
BEGIN;
CREATE SCHEMA sentinel;
REVOKE ALL ON SCHEMA sentinel FROM PUBLIC;

CREATE TABLE sentinel.tenant (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sentinel.membership (
  tenant_id uuid NOT NULL REFERENCES sentinel.tenant(id),
  subject_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','administrator','analyst')),
  revoked_at timestamptz,
  PRIMARY KEY (tenant_id, subject_id)
);
CREATE TABLE sentinel.protected_application (
  tenant_id uuid NOT NULL REFERENCES sentinel.tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  revoked_at timestamptz,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE sentinel.policy_version (
  tenant_id uuid NOT NULL,
  application_id uuid NOT NULL,
  version bigint NOT NULL CHECK (version > 0),
  rules jsonb NOT NULL CHECK (jsonb_typeof(rules) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, application_id, version),
  FOREIGN KEY (tenant_id, application_id)
    REFERENCES sentinel.protected_application(tenant_id, id)
);
CREATE TABLE sentinel.security_event (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL,
  policy_version bigint NOT NULL,
  request_id uuid NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('allow','challenge','step-up','deny')),
  reasons text[] NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, application_id, request_id),
  FOREIGN KEY (tenant_id, application_id, policy_version)
    REFERENCES sentinel.policy_version(tenant_id, application_id, version)
);
CREATE INDEX security_event_timeline
  ON sentinel.security_event(tenant_id, application_id, occurred_at DESC);

-- All tables remain inaccessible to runtime roles pending explicit least-privilege grants.
-- No generic tenant-context policy is granted here; verified identity binding and role
---specific policies must be introduced together in the next migration.
ALTER TABLE sentinel.tenant ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.tenant FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.membership ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.membership FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.protected_application ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.protected_application FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.policy_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.policy_version FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.security_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.security_event FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA sentinel FROM PUBLIC;
COMMIT;
