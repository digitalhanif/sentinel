BEGIN;
CREATE TABLE sentinel.realtime_outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id uuid NOT NULL,
  application_id uuid NOT NULL,
  observation_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  claim_until timestamptz,
  claim_id uuid,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  UNIQUE (tenant_id, application_id, observation_id),
  FOREIGN KEY (tenant_id, application_id, observation_id)
    REFERENCES sentinel.session_observation(tenant_id, application_id,id),
  CHECK ((claim_id IS NULL) = (claim_until IS NULL))
);
CREATE INDEX realtime_pending ON sentinel.realtime_outbox(id)
  WHERE published_at IS NULL;
ALTER TABLE sentinel.realtime_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.realtime_outbox FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.realtime_outbox FROM PUBLIC;
CREATE FUNCTION sentinel.enqueue_session_invalidation()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog AS $$
BEGIN
  INSERT INTO sentinel.realtime_outbox(tenant_id,application_id,observation_id)
    VALUES (NEW.tenant_id,NEW.application_id,NEW.id);
  PERFORM pg_notify('sentinel_realtime_wakeup','');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION sentinel.enqueue_session_invalidation() FROM PUBLIC;
CREATE TRIGGER session_observation_outbox
AFTER INSERT ON sentinel.session_observation
FOR EACH ROW EXECUTE FUNCTION sentinel.enqueue_session_invalidation();
-- Ingestion runtime requires restricted insert policies on observation and
-- outbox. A separate relay role must claim, acknowledge and prune outbox rows.
-- Publish tenant-scoped invalidations only; WebSocket subscriptions recheck
-- current membership and retrieve authorized data from PostgreSQL.
COMMIT;
