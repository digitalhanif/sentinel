BEGIN;

CREATE TABLE sentinel.observed_session (
  tenant_id uuid NOT NULL,
  application_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL,
  started_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, application_id, id),
  FOREIGN KEY (tenant_id, application_id)
    REFERENCES sentinel.protected_application(tenant_id,id),
  CHECK (expires_at > started_at)
);

CREATE TABLE sentinel.session_observation (
  tenant_id uuid NOT NULL,
  application_id uuid NOT NULL,
  session_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  source_id uuid NOT NULL,
  source_event_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN (
    'connected','activity','disconnected','reconnected','logout','expired',
    'revoked','ip_changed','network_changed','fingerprint_changed',
    'device_changed','authentication','challenge','dns_query',
    'dns_blocked','session_risk_changed'
  )),
  observed_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  encrypted_details bytea,
  key_version text,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, application_id, id),
  UNIQUE (tenant_id, application_id, source_id, source_event_id),
  FOREIGN KEY (tenant_id, application_id, session_id)
    REFERENCES sentinel.observed_session(tenant_id, application_id, id),
  CHECK (expires_at > observed_at),
  CHECK ((encrypted_details IS NULL) = (key_version IS NULL)),
  CHECK (kind NOT IN ('ip_changed','fingerprint_changed','device_changed',
    'network_changed','dns_query','dns_blocked') OR encrypted_details IS NOT NULL)
);
CREATE INDEX session_observation_timeline ON sentinel.session_observation
  (tenant_id, application_id, session_id, observed_at, id);
CREATE INDEX session_observation_retention ON sentinel.session_observation(expires_at);

ALTER TABLE sentinel.observed_session ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.observed_session FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.session_observation ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.session_observation FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.observed_session, sentinel.session_observation FROM PUBLIC;
-- No raw observation grants until dedicated ingestion and audited access roles
-- exist. Source authorization must bind tenant, application and permitted event kinds.
-- DNS observations are accepted only from separately authorized DNS infrastructure
-- or supported native collectors. Never infer DNS history from browser fingerprinting.
-- Session duration, connection counts, disconnection counts and terminal status
-- are derived from ordered, deduplicated lifecycle events. Disconnection is not logout.
-- A missing disconnect is resolved using heartbeat timeout, not fabricated timestamps.
COMMIT;
