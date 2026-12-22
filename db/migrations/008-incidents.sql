BEGIN;
CREATE TABLE sentinel.incident (
  tenant_id uuid NOT NULL,
  application_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  severity text NOT NULL CHECK(severity IN ('low','medium','high','critical')),
  status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','investigating','contained','resolved')),
  assigned_subject_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,application_id,id),
  FOREIGN KEY (tenant_id,application_id) REFERENCES sentinel.protected_application(tenant_id,id),
  FOREIGN KEY (tenant_id,assigned_subject_id) REFERENCES sentinel.membership(tenant_id,subject_id)
);
CREATE TABLE sentinel.incident_response (
  tenant_id uuid NOT NULL,
  application_id uuid NOT NULL,
  incident_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL,
  action text NOT NULL CHECK(action IN ('notify','revoke_session','suspend_subject','revoke_peer','quarantine_file')),
  target_id uuid NOT NULL,
  policy_version bigint NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','succeeded','failed','cancelled')),
  approved_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,application_id,id),
  UNIQUE (tenant_id,application_id,request_id),
  FOREIGN KEY (tenant_id,application_id,incident_id) REFERENCES sentinel.incident(tenant_id,application_id,id),
  FOREIGN KEY (tenant_id,application_id,policy_version) REFERENCES sentinel.policy_version(tenant_id,application_id,version),
  FOREIGN KEY (tenant_id,approved_by) REFERENCES sentinel.membership(tenant_id,subject_id),
  CHECK(action NOT IN ('suspend_subject','revoke_peer','quarantine_file') OR approved_by IS NOT NULL)
);
ALTER TABLE sentinel.incident ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.incident FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.incident_response ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.incident_response FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.incident,sentinel.incident_response FROM PUBLIC;
-- Authorized transaction checks role, target ownership, live approval, policy
-- version, entitlement and writes audit/outbox. Worker rechecks before execution.
COMMIT;
