import { channel, isInvalidation, type Scope } from "./realtime.js";

export interface ValkeyPublisherClient {
  publish(channel: string, message: string): Promise<number>;
}
export interface ValkeySubscriberClient {
  subscribe(channel: string, listener: (message: string, channel: string) => void): Promise<void>;
  unsubscribe(channel: string): Promise<void>;
}

export class ValkeyPublisher {
  constructor(private readonly client: ValkeyPublisherClient) {}
  async publish(name: string, message: "invalidate"): Promise<void> {
    if (!/^sentinel:events:[a-f0-9]{64}$/.test(name) || message !== "invalidate") {
      throw new Error("Invalid realtime publication");
    }
    await this.client.publish(name, message);
  }
}

// Each instance owns a dedicated subscriber connection for one authorized scope.
// The caller authenticates the session before constructing the subscription.
export class ValkeySubscription {
  private stopped = false;
  private started = false;
  private readonly name: string;

  constructor(
    private readonly client: ValkeySubscriberClient,
    scope: Scope,
    key: Uint8Array,
    private readonly invalidate: () => Promise<void>,
    private readonly onFailure: () => void,
  ) {
    this.name = channel(scope, key);
  }

  async start(): Promise<void> {
    if (this.started || this.stopped) throw new Error("Subscription unavailable");
    this.started = true;
    try {
      await this.client.subscribe(this.name, (message, receivedChannel) => {
        if (!this.stopped && isInvalidation(this.name, receivedChannel, message)) {
          void this.invalidate().catch(() => this.onFailure());
        }
      });
      if (this.stopped) {
        await this.client.unsubscribe(this.name);
        return;
      }
      // Subscribe first, then fetch the authorized snapshot to cover reconnect gaps.
      await this.invalidate();
    } catch {
      await this.stop().catch(() => undefined);
      this.onFailure();
      throw new Error("Realtime subscription unavailable");
    }
  }

  async stop(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    if (this.started) await this.client.unsubscribe(this.name);
  }
}
