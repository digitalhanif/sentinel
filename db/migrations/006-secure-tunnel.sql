BEGIN;
CREATE TABLE sentinel.tunnel_gateway (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  enabled boolean NOT NULL DEFAULT false
);
CREATE TABLE sentinel.tunnel_network (
  tenant_id uuid NOT NULL REFERENCES sentinel.tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  gateway_id uuid NOT NULL REFERENCES sentinel.tunnel_gateway(id),
  ipv4_pool cidr,
  ipv6_pool cidr,
  PRIMARY KEY (tenant_id,id),
  UNIQUE (tenant_id,id,gateway_id),
  CHECK (ipv4_pool IS NOT NULL OR ipv6_pool IS NOT NULL),
  CHECK (ipv4_pool IS NULL OR family(ipv4_pool)=4),
  CHECK (ipv6_pool IS NULL OR family(ipv6_pool)=6)
);
-- Provisioning serializes gateway allocation and rejects overlapping CIDRs.
CREATE TABLE sentinel.tunnel_peer (
  tenant_id uuid NOT NULL,
  network_id uuid NOT NULL,
  gateway_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL,
  subject_id uuid,
  public_key bytea NOT NULL CHECK (octet_length(public_key)=32),
  peer_v4 inet,
  peer_v6 inet,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','active','revoked')),
  generation bigint NOT NULL DEFAULT 1 CHECK (generation>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,network_id,gateway_id)
    REFERENCES sentinel.tunnel_network(tenant_id,id,gateway_id),
  FOREIGN KEY (tenant_id,application_id)
    REFERENCES sentinel.protected_application(tenant_id,id),
  UNIQUE (gateway_id,public_key),
  UNIQUE (gateway_id,peer_v4),
  UNIQUE (gateway_id,peer_v6),
  CHECK (peer_v4 IS NOT NULL OR peer_v6 IS NOT NULL),
  CHECK (peer_v4 IS NULL OR (family(peer_v4)=4 AND masklen(peer_v4)=32)),
  CHECK (peer_v6 IS NULL OR (family(peer_v6)=6 AND masklen(peer_v6)=128))
);
ALTER TABLE sentinel.tunnel_gateway ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.tunnel_gateway FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.tunnel_network ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.tunnel_network FORCE ROW LEVEL SECURITY;
ALTER TABLE sentinel.tunnel_peer ENABLE ROW LEVEL SECURITY;
ALTER TABLE sentinel.tunnel_peer FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sentinel.tunnel_gateway,sentinel.tunnel_network,sentinel.tunnel_peer FROM PUBLIC;
-- Dedicated provisioning service and atomic CIDR containment/overlap validation
-- are prerequisites to grants or activation. Private keys remain on the peer.
COMMIT;
