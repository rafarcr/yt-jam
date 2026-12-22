import { assertHost } from "../domain/permissions.js";
import { ForbiddenError, ValidationError } from "../domain/errors.js";
import { SessionService } from "./session-service.js";
import { QueueService } from "./queue-service.js";
import { PlaybackStore, type PlaybackState } from "./playback-store.js";

const sessions = new SessionService();
const queue = new QueueService();
const store = new PlaybackStore();

export class PlaybackService {
  async play(token: string) {
    const actor = await sessions.authenticate(token);
    assertHost(actor);
    await queue.ensurePlaying(actor.sessionId);
    const current = await store.get(actor.sessionId);
    if (!current.youtubeVideoId) {
      throw new ValidationError("Não há música na fila para reproduzir");
    }
    const next = await store.set(actor.sessionId, { ...current, status: "playing" });
    return { sessionId: actor.sessionId, playback: next, snapshot: await sessions.buildSnapshot(actor.sessionId, actor.id) };
  }

  async pause(token: string) {
    const actor = await sessions.authenticate(token);
    assertHost(actor);
    const current = await store.get(actor.sessionId);
    const next = await store.set(actor.sessionId, { ...current, status: "paused" });
    return { sessionId: actor.sessionId, playback: next };
  }

  async next(token: string) {
    const actor = await sessions.authenticate(token);
    assertHost(actor);
    const snapshot = await queue.playNext(actor.sessionId, actor.id);
    return { sessionId: actor.sessionId, snapshot };
  }

  async previous(token: string) {
    const snapshot = await queue.playPrevious(token);
    const actor = await sessions.authenticate(token);
    return { sessionId: actor.sessionId, snapshot };
  }

  async updateState(
    token: string,
    patch: Partial<Pick<PlaybackState, "positionSeconds" | "durationSeconds" | "volume" | "status">>,
  ) {
    const actor = await sessions.authenticate(token);
    assertHost(actor);
    const current = await store.get(actor.sessionId);
    if (patch.positionSeconds !== undefined && patch.positionSeconds < 0) {
      throw new ValidationError("Posição inválida");
    }
    if (patch.volume !== undefined && (patch.volume < 0 || patch.volume > 100)) {
      throw new ValidationError("Volume inválido");
    }
    const next = await store.set(actor.sessionId, {
      ...current,
      ...patch,
    });
    return { sessionId: actor.sessionId, playback: next };
  }

  async reportError(token: string, queueItemId: string, reason: string) {
    const actor = await sessions.authenticate(token);
    if (actor.role !== "HOST") throw new ForbiddenError();
    await queue.markUnavailable(actor.sessionId, queueItemId);
    return {
      sessionId: actor.sessionId,
      reason,
      snapshot: await sessions.buildSnapshot(actor.sessionId, actor.id),
    };
  }
}
