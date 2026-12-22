import { RealtimeConnection, type RealtimeDependencies, type RealtimeSocket, type SessionScope } from "./realtime.js";
import { ValkeySubscription, type ValkeySubscriberClient } from "./valkey-realtime.js";

export interface UpgradeRequest {
  host: string;
  origin: string;
  path: string;
  // Set by the trusted TLS listener after verifying the designated Caddy certificate.
  proxyAuthenticated: boolean;
  cookie: string;
}
export interface GatewayDependencies extends RealtimeDependencies {
  authenticate(cookie: string): Promise<SessionScope | null>;
  subscriber(): Promise<ValkeySubscriberClient & { disconnect(): void }>;
  accept(request: UpgradeRequest): Promise<RealtimeSocket & {
    onMessage(listener: () => void): void;
    onClose(listener: () => void): void;
  }>;
}
export async function openRealtime(
  request: UpgradeRequest, expectedHost: string, expectedOrigin: string,
  key: Uint8Array, dependencies: GatewayDependencies,
): Promise<boolean> {
  if (!request.proxyAuthenticated || request.host !== expectedHost ||
      request.origin !== expectedOrigin || request.path !== "/ws/security/events") return false;
  const scope = await dependencies.authenticate(request.cookie);
  if (!scope || !await dependencies.authorize(scope)) return false;

  const client = await dependencies.subscriber();
  let socket;
  try {
    socket = await dependencies.accept(request);
  } catch {
    client.disconnect();
    return false;
  }
  const connection = new RealtimeConnection(scope, socket, dependencies);
  const subscription = new ValkeySubscription(client, scope, key,
    () => connection.invalidate(), () => connection.close(1011));
  socket.onMessage(() => connection.receive());
  socket.onClose(() => {
    connection.close();
    void subscription.stop().catch(() => undefined).finally(() => client.disconnect());
  });
  try {
    await subscription.start();
    return true;
  } catch {
    connection.close(1011);
    client.disconnect();
    return false;
  }
}
// Native transport must enforce mTLS peer verification, maxPayload=1024,
// disabled compression, bounded connection admission, heartbeat and timeouts.
// The authenticated session supplies the scope; no browser-selected channel.
