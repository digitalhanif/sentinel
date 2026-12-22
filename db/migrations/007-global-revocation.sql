BEGIN;
CREATE TABLE sentinel.subject_access (
  tenant_id uuid NOT NULL REFERENCES sentinel.tenant(id),
  subject_id uuid NOT NULL,
  epoch bigint NOT NULL DEFAULT 1 CHECK (epoch>0),
  suspended boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,subject_id)
);
CREATE TABLE sentinel.subject_access_event (
  tenant_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  epoch bigint NOT NULL CHECK (epoch>0),
  actor_id uuid NOT NULL,
  request_id uuid NOT NULL,
  action text NOT NULL CHECK(action IN ('suspend','restore','revoke')),
  reason_code text NOT NULL CHECK(length(reason_code) BETWEEN 1 AND 128),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,subject_id,epoch),
  UNIQUE (tenant_id,request_id),
  FOREIGN KEY (tenant_id,subject_id) REFERENCES sentinel.subject_access(tenant_id,subject_id)
);
CREATE TABLE sentinel.revocation_delivery (
  tenant_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  epoch bigint NOT NULL,
  application_id uuid NOT NULL,
  acknowledged_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,subject_id,epoch,application_id),
  FOREIGN KEY (tenant_id,subject_id,epoch)
    REFERENCES sentinel.subject_access_event(tenant_id,subject_id,epoch),
  FOREIGN KEY (tenant_id,application_id)
    REFERENCES sentinel.protected_application(tenant_id,id)
);
CREATE INDEX revocation_pending ON sentinel.revocation_delivery(tenant_id,application_id,created_at)
  WHERE acknowledged_at IS NULL;
ALTER TABLE sentinel.subject_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.subject_access FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.subject_access_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.subject_access_event FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.revocation_delivery ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.revocation_delivery FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.subject_access,sentinel.subject_access_event,sentinel.revocation_delivery FROM PUBLIC;
-- Privileged mutation must atomically recheck caller role, subject ownership,
-- step-up receipt, idempotency and increment epoch, insert audit event and
-- enumerate authorized targets. Acknowledgments require app service identity.
-- Restore increments epoch again: old sessions remain invalid.
COMMIT;
