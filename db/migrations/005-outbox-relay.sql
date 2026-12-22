BEGIN;
CREATE ROLE sentinel_relay NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA sentinel TO sentinel_relay;
GRANT SELECT ON sentinel.realtime_outbox TO sentinel_relay;
GRANT UPDATE (claim_id,claim_until,attempts,published_at) ON sentinel.realtime_outbox TO sentinel_relay;
CREATE POLICY relay_read ON sentinel.realtime_outbox FOR SELECT TO sentinel_relay USING (true);
CREATE POLICY relay_update ON sentinel.realtime_outbox FOR UPDATE TO sentinel_relay
USING (published_at IS NULL) WITH CHECK (true);

CREATE FUNCTION sentinel.claim_outbox(p_claim uuid,p_limit integer,p_lease integer)
RETURNS TABLE(id bigint,tenant_id uuid,application_id uuid,claim_id uuid)
LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog AS $$
  WITH candidates AS (
    SELECT o.id FROM sentinel.realtime_outbox o
    WHERE o.published_at IS NULL AND (o.claim_until IS NULL OR o.claim_until <= now())
      AND p_claim IS NOT NULL AND p_limit BETWEEN 1 AND 100 AND p_lease BETWEEN 5 AND 60
    ORDER BY o.id LIMIT greatest(0,least(p_limit,100))
    FOR UPDATE SKIP LOCKED
  )
  UPDATE sentinel.realtime_outbox o
  SET claim_id=p_claim,claim_until=now()+make_interval(secs=>p_lease),attempts=o.attempts+1
  FROM candidates c WHERE o.id=c.id
  RETURNING o.id,o.tenant_id,o.application_id,o.claim_id
$$;
CREATE FUNCTION sentinel.acknowledge_outbox(p_id bigint,p_claim uuid)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path = pg_catalog AS $$
  WITH acknowledged AS (
    UPDATE sentinel.realtime_outbox
    SET published_at=now(),claim_id=NULL,claim_until=NULL
    WHERE id=p_id AND claim_id=p_claim AND claim_until>now() AND published_at IS NULL
    RETURNING id
  ) SELECT EXISTS(SELECT 1 FROM acknowledged)
$$;
REVOKE ALL ON FUNCTION sentinel.claim_outbox(uuid,integer,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION sentinel.acknowledge_outbox(bigint,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sentinel.claim_outbox(uuid,integer,integer) TO sentinel_relay;
GRANT EXECUTE ON FUNCTION sentinel.acknowledge_outbox(bigint,uuid) TO sentinel_relay;
COMMIT;
