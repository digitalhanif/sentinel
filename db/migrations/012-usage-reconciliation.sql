BEGIN;
CREATE ROLE sentinel_usage_reconciler NOLOGIN NOSUPERUSER NOBYPASSRLS;
ALTER TABLE sentinel.usage_request ADD COLUMN reserved_at timestamptz NOT NULL DEFAULT statement_timestamp();
CREATE INDEX usage_request_pending_reconciliation
  ON sentinel.usage_request(tenant_id, application_id, reserved_at, request_id)
  WHERE status = 'reserved';

CREATE FUNCTION sentinel.pending_usage_reconciliation(
  p_tenant uuid, p_application uuid, p_limit integer
)
RETURNS TABLE(request_id uuid, month_start date, units bigint, reserved_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT q.request_id, q.month_start, q.units, q.reserved_at
  FROM sentinel.usage_request q
  WHERE q.tenant_id=p_tenant AND q.application_id=p_application
    AND q.status='reserved'
    AND q.reserved_at<=statement_timestamp()-interval '5 minutes'
    AND p_limit BETWEEN 1 AND 100
  ORDER BY q.reserved_at, q.request_id
  LIMIT CASE WHEN p_limit BETWEEN 1 AND 100 THEN p_limit ELSE 0 END
$$;
GRANT CREATE ON SCHEMA sentinel TO sentinel_usage_owner;
ALTER FUNCTION sentinel.pending_usage_reconciliation(uuid,uuid,integer) OWNER TO sentinel_usage_owner;
REVOKE CREATE ON SCHEMA sentinel FROM sentinel_usage_owner;
REVOKE ALL ON FUNCTION sentinel.pending_usage_reconciliation(uuid,uuid,integer) FROM PUBLIC;
GRANT USAGE ON SCHEMA sentinel TO sentinel_usage_reconciler;
GRANT EXECUTE ON FUNCTION sentinel.pending_usage_reconciliation(uuid,uuid,integer)
  TO sentinel_usage_reconciler;
-- The private worker resolves tenant and application from its authorized job.
-- Age is a review signal. Only authoritative provider receipts can settle or
-- release a reservation. Existing rows receive the migration timestamp.
COMMIT;
