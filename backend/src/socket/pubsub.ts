/**
 * In-process pub/sub for single-instance deployments.
 * Swap this with a Redis adapter when scaling horizontally.
 */
import { EventEmitter } from 'events';

class PubSub extends EventEmitter {
  publish(channel: string, data: unknown): void {
    this.emit(channel, data);
  }

  subscribe(channel: string, handler: (data: unknown) => void): () => void {
    this.on(channel, handler);
    return () => this.off(channel, handler);
  }
}

export const pubsub = new PubSub();
pubsub.setMaxListeners(200);

export function matchChannel(matchId: string): string {
  return `match:${matchId}`;
}
