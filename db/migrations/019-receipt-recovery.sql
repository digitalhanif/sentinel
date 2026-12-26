BEGIN;
-- Keep receipt-less reservations held without blocking later confirmed outcomes.
GRANT SELECT ON sentinel.usage_provider_receipt TO sentinel_usage_owner;
CREATE POLICY receipt_recovery ON sentinel.usage_provider_receipt
  FOR SELECT TO sentinel_usage_owner USING (true);
CREATE FUNCTION sentinel.recover_usage(p_tenant uuid,p_application uuid,p_limit integer)
RETURNS TABLE(reviewed integer,closed integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  item record;
  result text;
BEGIN
  reviewed := 0;
  closed := 0;
  IF p_tenant IS NULL OR p_application IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 25 THEN
    RAISE EXCEPTION 'Invalid recovery scope or limit';
  END IF;
  FOR item IN
    SELECT q.request_id,r.outcome
    FROM sentinel.usage_request q JOIN sentinel.usage_provider_receipt r
      USING (tenant_id,application_id,request_id,units)
    WHERE q.tenant_id=p_tenant AND q.application_id=p_application AND q.status='reserved'
      AND q.reserved_at<=statement_timestamp()-interval '5 minutes'
    ORDER BY q.reserved_at,q.request_id LIMIT p_limit
  LOOP
    reviewed := reviewed+1;
    result := sentinel.finish_usage(p_tenant,p_application,item.request_id,item.outcome='billable');
    IF (item.outcome='billable' AND result IN ('settled','existing_settled'))
      OR (item.outcome='not_billable' AND result IN ('released','existing_released')) THEN
      closed := closed+1;
    END IF;
  END LOOP;
  RETURN NEXT;
END $$;
GRANT CREATE ON SCHEMA sentinel TO sentinel_usage_owner;
ALTER FUNCTION sentinel.recover_usage(uuid,uuid,integer) OWNER TO sentinel_usage_owner;
REVOKE CREATE ON SCHEMA sentinel FROM sentinel_usage_owner;
REVOKE ALL ON FUNCTION sentinel.recover_usage(uuid,uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sentinel.recover_usage(uuid,uuid,integer) TO sentinel_usage_reconciler;
COMMIT;
