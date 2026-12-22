const eventKinds = [
  "connected", "activity", "disconnected", "reconnected", "logout", "expired",
  "revoked", "ip_changed", "network_changed", "fingerprint_changed",
  "device_changed", "authentication", "challenge", "dns_query",
  "dns_blocked", "session_risk_changed",
] as const;

type EventKind = typeof eventKinds[number];
const kinds = new Set<string>(eventKinds);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AuthorizedSource {
  tenantId: string;
  applicationId: string;
  sourceId: string;
  permittedKinds: ReadonlySet<EventKind>;
}

export interface Observation {
  sourceEventId: string;
  sessionId: string;
  kind: EventKind;
  observedAt: string;
  encryptedDetails?: Uint8Array;
  keyVersion?: string;
}

export interface ObservationStore {
  // Implement atomically: validate session ownership, verify current source
  // authorization, insert unique source event, and create realtime outbox record.
  // Reused event ID with different payload must return conflict.
  append(source: AuthorizedSource, observation: Observation): Promise<"accepted" | "duplicate" | "conflict" | "denied">;
}

/** Call after service authentication and bounded request-body parsing. */
export async function ingestObservation(
  source: AuthorizedSource,
  observation: Observation,
  store: ObservationStore,
  now = Date.now(),
): Promise<"accepted" | "duplicate" | "conflict" | "denied"> {
  if (![source.tenantId, source.applicationId, source.sourceId,
    observation.sourceEventId, observation.sessionId].every(value =>
      typeof value === "string" && uuid.test(value))) return "denied";
  if (!kinds.has(observation.kind) || !source.permittedKinds.has(observation.kind)) return "denied";

  const observed = Date.parse(observation.observedAt);
  if (!Number.isFinite(observed) || observed > now + 30_000 ||
      observed < now - 300_000) return "denied";

  const sensitive = ["ip_changed", "network_changed", "fingerprint_changed",
    "device_changed", "dns_query", "dns_blocked"].includes(observation.kind);
  if (sensitive && !observation.encryptedDetails) return "denied";
  if (observation.encryptedDetails !== undefined) {
    if (!(observation.encryptedDetails instanceof Uint8Array) ||
        observation.encryptedDetails.byteLength === 0 ||
        observation.encryptedDetails.byteLength > 16_384 ||
        typeof observation.keyVersion !== "string" ||
        !/^[a-zA-Z0-9._-]{1,128}$/.test(observation.keyVersion)) return "denied";
  } else if (observation.keyVersion !== undefined) return "denied";

  return store.append(source, observation);
}
