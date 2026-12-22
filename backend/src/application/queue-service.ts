import { prisma } from "../infrastructure/prisma.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../domain/errors.js";
import {
  assertCanAdd,
  assertCanRemove,
  assertCanVote,
  assertHost,
} from "../domain/permissions.js";
import { nextPosition, sortQueue } from "../domain/queue.js";
import { YoutubeClient } from "../infrastructure/youtube-client.js";
import { SessionService } from "./session-service.js";
import { PlaybackStore } from "./playback-store.js";
import { mapQueueItem } from "./mappers.js";

const youtube = new YoutubeClient();
const sessions = new SessionService();
const playbackStore = new PlaybackStore();

export class QueueService {
  async search(token: string, query: string) {
    const actor = await sessions.authenticate(token);
    assertCanSearchSafe(actor, actor.session.settings!);
    return youtube.searchMusic(query);
  }

  async add(token: string, youtubeVideoId: string) {
    const actor = await sessions.authenticate(token);
    const settings = actor.session.settings!;
    assertCanAdd(actor, settings);

    const videoId = youtubeVideoId.trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      throw new ValidationError("ID de vídeo inválido");
    }

    const duplicate = await prisma.queueItem.findFirst({
      where: {
        sessionId: actor.sessionId,
        status: { in: ["QUEUED", "PLAYING"] },
        track: { youtubeVideoId: videoId },
      },
    });
    if (duplicate) throw new ConflictError("Esta música já está na fila");

    if (actor.role !== "HOST") {
      const count = await prisma.queueItem.count({
        where: {
          sessionId: actor.sessionId,
          addedByParticipantId: actor.id,
          status: { in: ["QUEUED", "PLAYING"] },
        },
      });
      if (count >= settings.maxTracksPerParticipant) {
        throw new ForbiddenError("Limite de músicas por participante atingido");
      }
    }

    const video = await youtube.getVideo(videoId);
    if (!video) throw new NotFoundError("Vídeo indisponível ou não incorporável");

    const track = await prisma.track.upsert({
      where: { youtubeVideoId: video.youtubeVideoId },
      update: {
        title: video.title,
        channelTitle: video.channelTitle,
        thumbnailUrl: video.thumbnailUrl,
        durationSeconds: video.durationSeconds,
      },
      create: video,
    });

    const queued = await prisma.queueItem.findMany({
      where: { sessionId: actor.sessionId, status: "QUEUED" },
      select: { position: true },
    });

    await prisma.queueItem.create({
      data: {
        sessionId: actor.sessionId,
        trackId: track.id,
        addedByParticipantId: actor.id,
        position: nextPosition(queued),
      },
    });

    return sessions.buildSnapshot(actor.sessionId, actor.id);
  }

  async remove(token: string, queueItemId: string) {
    const actor = await sessions.authenticate(token);
    const item = await prisma.queueItem.findFirst({
      where: { id: queueItemId, sessionId: actor.sessionId },
    });
    if (!item) throw new NotFoundError("Item da fila não encontrado");
    if (item.status === "PLAYING" && actor.role !== "HOST") {
      throw new ForbiddenError("Apenas o anfitrião pode remover a música em reprodução");
    }
    assertCanRemove(actor, actor.session.settings!, item.addedByParticipantId);

    await prisma.queueItem.update({
      where: { id: item.id },
      data: { status: "REMOVED" },
    });

    if (item.status === "PLAYING") {
      await this.advanceInternal(actor.sessionId);
    }

    return sessions.buildSnapshot(actor.sessionId, actor.id);
  }

  async reorder(token: string, orderedIds: string[]) {
    const actor = await sessions.authenticate(token);
    assertHost(actor);

    const queued = await prisma.queueItem.findMany({
      where: { sessionId: actor.sessionId, status: "QUEUED" },
    });
    const queuedIds = new Set(queued.map((item) => item.id));
    if (orderedIds.length !== queued.length || orderedIds.some((id) => !queuedIds.has(id))) {
      throw new ValidationError("A reordenação deve incluir exatamente os itens atuais da fila");
    }

    await prisma.$transaction(
      orderedIds.map((id, index) =>
        prisma.queueItem.update({
          where: { id },
          data: { position: index + 1 },
        }),
      ),
    );

    return sessions.buildSnapshot(actor.sessionId, actor.id);
  }

  async vote(token: string, queueItemId: string) {
    const actor = await sessions.authenticate(token);
    assertCanVote(actor, actor.session.settings!);

    const item = await prisma.queueItem.findFirst({
      where: { id: queueItemId, sessionId: actor.sessionId, status: "QUEUED" },
    });
    if (!item) throw new NotFoundError("Música não está disponível para votação");

    const existing = await prisma.vote.findUnique({
      where: {
        queueItemId_participantId: {
          queueItemId,
          participantId: actor.id,
        },
      },
    });

    if (existing) {
      await prisma.$transaction([
        prisma.vote.delete({ where: { id: existing.id } }),
        prisma.queueItem.update({
          where: { id: queueItemId },
          data: { voteCount: { decrement: 1 } },
        }),
      ]);
    } else {
      await prisma.$transaction([
        prisma.vote.create({
          data: { queueItemId, participantId: actor.id },
        }),
        prisma.queueItem.update({
          where: { id: queueItemId },
          data: { voteCount: { increment: 1 } },
        }),
      ]);
    }

    return sessions.buildSnapshot(actor.sessionId, actor.id);
  }

  async playItem(token: string, queueItemId: string) {
    const actor = await sessions.authenticate(token);
    assertHost(actor);
    await this.startItem(actor.sessionId, queueItemId);
    return sessions.buildSnapshot(actor.sessionId, actor.id);
  }

  async playNext(sessionId: string, actorId: string) {
    await this.advanceInternal(sessionId);
    return sessions.buildSnapshot(sessionId, actorId);
  }

  async playPrevious(token: string) {
    const actor = await sessions.authenticate(token);
    assertHost(actor);

    const history = await prisma.playbackHistory.findMany({
      where: { sessionId: actor.sessionId },
      orderBy: { startedAt: "desc" },
      take: 2,
      include: { track: true },
    });

    const previous = history[1] ?? history[0];
    if (!previous) throw new NotFoundError("Não há música anterior no histórico");

    const current = await prisma.queueItem.findFirst({
      where: { sessionId: actor.sessionId, status: "PLAYING" },
    });
    if (current) {
      await prisma.queueItem.update({
        where: { id: current.id },
        data: { status: "QUEUED", voteCount: current.voteCount },
      });
    }

    const restored = await prisma.queueItem.create({
      data: {
        sessionId: actor.sessionId,
        trackId: previous.trackId,
        addedByParticipantId: actor.id,
        position: 0,
        status: "QUEUED",
      },
    });

    await this.startItem(actor.sessionId, restored.id);
    return sessions.buildSnapshot(actor.sessionId, actor.id);
  }

  async markUnavailable(sessionId: string, queueItemId: string) {
    const item = await prisma.queueItem.findFirst({
      where: { id: queueItemId, sessionId, status: "PLAYING" },
    });
    if (!item) return;
    await prisma.queueItem.update({
      where: { id: item.id },
      data: { status: "UNAVAILABLE" },
    });
    await prisma.playbackHistory.updateMany({
      where: { sessionId, queueItemId: item.id, endedAt: null },
      data: { endedAt: new Date() },
    });
    await this.advanceInternal(sessionId);
  }

  async ensurePlaying(sessionId: string) {
    const playing = await prisma.queueItem.findFirst({
      where: { sessionId, status: "PLAYING" },
    });
    if (playing) return;
    await this.advanceInternal(sessionId);
  }

  async listQueue(sessionId: string, actorId: string) {
    const settings = await prisma.sessionSettings.findUnique({ where: { sessionId } });
    const items = await prisma.queueItem.findMany({
      where: { sessionId, status: "QUEUED" },
      include: { track: true, addedBy: true, votes: true },
    });
    return sortQueue(items, settings?.queueMode ?? "FIFO").map((item) => mapQueueItem(item, actorId));
  }

  private async startItem(sessionId: string, queueItemId: string) {
    const item = await prisma.queueItem.findFirst({
      where: { id: queueItemId, sessionId, status: { in: ["QUEUED", "PLAYING"] } },
      include: { track: true },
    });
    if (!item) throw new NotFoundError("Música não encontrada na fila");

    const current = await prisma.queueItem.findFirst({
      where: { sessionId, status: "PLAYING" },
    });
    if (current && current.id !== item.id) {
      await prisma.queueItem.update({
        where: { id: current.id },
        data: { status: "SKIPPED" },
      });
      await prisma.playbackHistory.updateMany({
        where: { sessionId, queueItemId: current.id, endedAt: null },
        data: { endedAt: new Date() },
      });
    }

    await prisma.queueItem.update({
      where: { id: item.id },
      data: { status: "PLAYING" },
    });

    await prisma.playbackHistory.create({
      data: {
        sessionId,
        trackId: item.trackId,
        queueItemId: item.id,
      },
    });

    const previous = await playbackStore.get(sessionId);
    await playbackStore.set(sessionId, {
      queueItemId: item.id,
      youtubeVideoId: item.track.youtubeVideoId,
      status: "playing",
      positionSeconds: 0,
      durationSeconds: item.track.durationSeconds,
      volume: previous.volume,
      updatedAt: new Date().toISOString(),
    });
  }

  private async advanceInternal(sessionId: string) {
    const current = await prisma.queueItem.findFirst({
      where: { sessionId, status: "PLAYING" },
    });
    if (current) {
      await prisma.queueItem.update({
        where: { id: current.id },
        data: { status: current.status === "PLAYING" ? "PLAYED" : current.status },
      });
      await prisma.playbackHistory.updateMany({
        where: { sessionId, queueItemId: current.id, endedAt: null },
        data: { endedAt: new Date() },
      });
    }

    const settings = await prisma.sessionSettings.findUnique({ where: { sessionId } });
    const queued = await prisma.queueItem.findMany({
      where: { sessionId, status: "QUEUED" },
      include: { track: true },
    });
    const next = sortQueue(queued, settings?.queueMode ?? "FIFO")[0];
    if (!next) {
      await playbackStore.set(sessionId, {
        queueItemId: null,
        youtubeVideoId: null,
        status: "idle",
        positionSeconds: 0,
        durationSeconds: 0,
        volume: (await playbackStore.get(sessionId)).volume,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    await this.startItem(sessionId, next.id);
  }
}

function assertCanSearchSafe(
  actor: { id: string; role: "HOST" | "GUEST"; isBlocked: boolean },
  settings: {
    allowGuestAdd: boolean;
    allowGuestVote: boolean;
    allowGuestRemoveOwn: boolean;
    allowGuestSearch: boolean;
  },
) {
  if (actor.isBlocked) throw new ForbiddenError("Participante bloqueado");
  if (actor.role !== "HOST" && !settings.allowGuestSearch) {
    throw new ForbiddenError("Pesquisa desabilitada para participantes");
  }
}
