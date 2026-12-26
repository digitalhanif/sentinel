BEGIN;
CREATE ROLE sentinel_usage_receipt_writer NOLOGIN NOSUPERUSER NOBYPASSRLS;
ALTER TABLE sentinel.usage_request ADD UNIQUE (tenant_id, application_id, request_id, units);
CREATE TABLE sentinel.usage_provider_receipt (
  tenant_id uuid NOT NULL,
  application_id uuid NOT NULL,
  request_id uuid NOT NULL,
  units bigint NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('billable','not_billable')),
  received_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (tenant_id, application_id, request_id),
  FOREIGN KEY (tenant_id, application_id, request_id, units)
    REFERENCES sentinel.usage_request(tenant_id, application_id, request_id, units)
);
ALTER TABLE sentinel.usage_provider_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.usage_provider_receipt FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.usage_provider_receipt FROM PUBLIC;
GRANT USAGE ON SCHEMA sentinel TO sentinel_usage_receipt_writer;
GRANT INSERT (tenant_id, application_id, request_id, units, outcome)
  ON sentinel.usage_provider_receipt TO sentinel_usage_receipt_writer;
GRANT SELECT ON sentinel.usage_provider_receipt TO sentinel_usage_reconciler;
CREATE POLICY receipt_insert ON sentinel.usage_provider_receipt
  FOR INSERT TO sentinel_usage_receipt_writer WITH CHECK (true);
CREATE POLICY receipt_read ON sentinel.usage_provider_receipt
  FOR SELECT TO sentinel_usage_reconciler USING (true);
-- Assign only to private service logins. Writer authenticates provider evidence
-- before insertion. Duplicate or contradictory receipts cannot overwrite a row.
-- Workers derive scope from authenticated jobs. These roles are service-wide.
COMMIT;
