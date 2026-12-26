BEGIN;
CREATE TABLE sentinel.plan_version (
  plan_code text NOT NULL CHECK (plan_code IN ('essential','professional','business','enterprise')),
  version bigint NOT NULL CHECK (version > 0),
  monthly_price_cents bigint CHECK (monthly_price_cents >= 0),
  annual_price_cents bigint CHECK (annual_price_cents >= 0),
  limits jsonb NOT NULL CHECK (jsonb_typeof(limits) = 'object'),
  PRIMARY KEY (plan_code, version)
);
INSERT INTO sentinel.plan_version VALUES
('essential',1,1900,18240,'{"apps":1,"checks":10000,"devices":10,"tunnels":0,"webhooks":1,"retention_days":30}'),
('professional',1,4900,47040,'{"apps":5,"checks":100000,"devices":50,"tunnels":3,"webhooks":5,"retention_days":90}'),
('business',1,14900,143040,'{"apps":20,"checks":500000,"devices":250,"tunnels":10,"webhooks":20,"retention_days":180}'),
('enterprise',1,NULL,NULL,'{}');
CREATE TABLE sentinel.subscription (
  tenant_id uuid PRIMARY KEY REFERENCES sentinel.tenant(id),
  plan_code text NOT NULL,
  plan_version bigint NOT NULL,
  status text NOT NULL CHECK (status IN ('pending','active','suspended','expired','cancelled')),
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > starts_at),
  FOREIGN KEY (plan_code, plan_version) REFERENCES sentinel.plan_version(plan_code, version)
);
CREATE TABLE sentinel.usage_period (
  tenant_id uuid NOT NULL REFERENCES sentinel.subscription(tenant_id),
  month_start date NOT NULL CHECK (extract(day FROM month_start) = 1),
  checks_limit bigint NOT NULL CHECK (checks_limit >= 0),
  checks_used bigint NOT NULL DEFAULT 0 CHECK (checks_used >= 0),
  checks_reserved bigint NOT NULL DEFAULT 0 CHECK (checks_reserved >= 0),
  PRIMARY KEY (tenant_id, month_start),
  CHECK (checks_reserved <= checks_limit AND checks_used <= checks_limit - checks_reserved)
);
CREATE TABLE sentinel.usage_request (
  tenant_id uuid NOT NULL,
  month_start date NOT NULL,
  request_id uuid NOT NULL,
  application_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('reserved','settled','released')),
  units bigint NOT NULL CHECK (units > 0),
  PRIMARY KEY (tenant_id, request_id),
  FOREIGN KEY (tenant_id, month_start) REFERENCES sentinel.usage_period(tenant_id, month_start),
  FOREIGN KEY (tenant_id, application_id) REFERENCES sentinel.protected_application(tenant_id, id)
);
ALTER TABLE sentinel.plan_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.plan_version FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.subscription ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.subscription FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.usage_period ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.usage_period FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.usage_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.usage_request FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.plan_version, sentinel.subscription, sentinel.usage_period, sentinel.usage_request FROM PUBLIC;
-- The billing service resolves the UTC month and updates counters and request
-- state together. No runtime access is granted by this migration.
COMMIT;
