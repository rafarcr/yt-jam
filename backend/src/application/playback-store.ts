import { redis } from "../infrastructure/redis.js";

export type PlaybackState = {
  queueItemId: string | null;
  youtubeVideoId: string | null;
  status: "idle" | "playing" | "paused";
  positionSeconds: number;
  durationSeconds: number;
  volume: number;
  updatedAt: string;
};

const defaultState = (): PlaybackState => ({
  queueItemId: null,
  youtubeVideoId: null,
  status: "idle",
  positionSeconds: 0,
  durationSeconds: 0,
  volume: 80,
  updatedAt: new Date().toISOString(),
});

export class PlaybackStore {
  private key(sessionId: string): string {
    return `session:${sessionId}:playback`;
  }

  async get(sessionId: string): Promise<PlaybackState> {
    const raw = await redis.get(this.key(sessionId));
    if (!raw) return defaultState();
    return JSON.parse(raw) as PlaybackState;
  }

  async set(sessionId: string, state: PlaybackState): Promise<PlaybackState> {
    const next = { ...state, updatedAt: new Date().toISOString() };
    await redis.set(this.key(sessionId), JSON.stringify(next), "EX", 60 * 60 * 24);
    return next;
  }

  async clear(sessionId: string): Promise<void> {
    await redis.del(this.key(sessionId));
  }
}
