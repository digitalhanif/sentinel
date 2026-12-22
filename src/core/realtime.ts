import { createHmac, timingSafeEqual } from "node:crypto";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Scope {
  tenantId: string;
  applicationId: string;
}

export interface SessionScope extends Scope {
  sessionId: string;
}

export interface RealtimeDependencies {
  authorize(session: SessionScope): Promise<boolean>;
  // Snapshot query must independently enforce membership and the same scope.
  snapshot(session: SessionScope): Promise<unknown>;
}

export interface RealtimeSocket {
  readonly bufferedAmount: number;
  send(data: string): void;
  close(code: number): void;
}

export function channel(scope: Scope, key: Uint8Array): string {
  if (!uuid.test(scope.tenantId) || !uuid.test(scope.applicationId) ||
      key.byteLength < 32) throw new Error("Invalid realtime configuration");
  return "sentinel:events:" + createHmac("sha256", key)
    .update(scope.tenantId.toLowerCase() + ":" + scope.applicationId.toLowerCase())
    .digest("hex");
}

// The publisher and subscriber use separate Valkey ACL identities.
// Only a fixed invalidation marker is transmitted. The channel names are scoped.
export function isInvalidation(expectedChannel: string, receivedChannel: string,
  payload: string): boolean {
  if (payload !== "invalidate" || expectedChannel.length !== receivedChannel.length) {
    return false;
  }
  const expected = Buffer.from(expectedChannel);
  const received = Buffer.from(receivedChannel);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export class RealtimeConnection {
  private pending = false;
  private running = false;
  private closed = false;

  constructor(private readonly scope: SessionScope,
    private readonly socket: RealtimeSocket,
    private readonly dependencies: RealtimeDependencies) {}

  // Call after authenticated exact-origin WebSocket upgrade, on reconnect,
  // and on a validated Valkey invalidation for this connection's channel.
  async invalidate(): Promise<void> {
    if (this.closed) return;
    this.pending = true;
    if (this.running) return;
    this.running = true;
    try {
      while (this.pending && !this.closed) {
        this.pending = false;
        if (!await this.dependencies.authorize(this.scope)) {
          this.close(1008);
          return;
        }
        const snapshot = await this.dependencies.snapshot(this.scope);
        if (this.closed) return;
        const body = JSON.stringify({ type: "snapshot", data: snapshot });
        if (Buffer.byteLength(body) > 65_536 || this.socket.bufferedAmount > 65_536) {
          this.close(1013);
          return;
        }
        if (!await this.dependencies.authorize(this.scope)) {
          this.close(1008);
          return;
        }
        if (!this.closed) this.socket.send(body);
      }
    } catch {
      this.close(1011);
    } finally {
      this.running = false;
    }
  }

  // This channel is server-push only. No browser-controlled subscriptions.
  receive(): void { this.close(1008); }

  close(code = 1000): void {
    if (this.closed) return;
    this.closed = true;
    this.socket.close(code);
  }
}
