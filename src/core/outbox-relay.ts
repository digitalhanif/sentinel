import { randomUUID } from "node:crypto";
import { channel, type Scope } from "./realtime.js";

export interface ClaimedEvent extends Scope {
  id: string;
  claimId: string;
}

export interface OutboxRepository {
  // Claim uses a single transaction, SKIP LOCKED and database-clock expiry.
  claim(claimId: string, limit: number, leaseSeconds: number): Promise<readonly ClaimedEvent[]>;
  acknowledge(id: string, claimId: string): Promise<boolean>;
}

export interface InvalidationPublisher {
  // Transport enforces a bounded I/O deadline and a scoped Valkey ACL.
  publish(channel: string, message: "invalidate"): Promise<void>;
}

export class OutboxRelay {
  private running = false;

  constructor(
    private readonly repository: OutboxRepository,
    private readonly publisher: InvalidationPublisher,
    private readonly channelKey: Uint8Array,
  ) {}

  async drain(): Promise<{ published: number; retryRequired: boolean }> {
    if (this.running) return { published: 0, retryRequired: true };
    this.running = true;
    let published = 0;
    try {
      const claimId = randomUUID();
      const events = await this.repository.claim(claimId, 1, 30);
      for (const event of events) {
        if (event.claimId !== claimId) throw new Error("Invalid outbox claim");
        await this.publisher.publish(channel(event, this.channelKey), "invalidate");
        if (!(await this.repository.acknowledge(event.id, claimId))) {
          return { published, retryRequired: true };
        }
        published++;
      }
      return { published, retryRequired: events.length > 0 };
    } catch {
      // Unacknowledged claims expire. Duplicate invalidations are harmless.
      return { published, retryRequired: true };
    } finally {
      this.running = false;
    }
  }
}
