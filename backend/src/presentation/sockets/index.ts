import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { AppError } from "../../domain/errors.js";
import { logger } from "../../infrastructure/logger.js";
import { SessionService } from "../../application/session-service.js";
import { QueueService } from "../../application/queue-service.js";
import { PlaybackService } from "../../application/playback-service.js";
import { addTrackSchema, reorderSchema, settingsSchema } from "../http/schemas.js";
import { resolveCorsOrigin } from "../http/cors-origin.js";

const sessions = new SessionService();
const queue = new QueueService();
const playback = new PlaybackService();

type SocketData = {
  token: string;
  sessionId: string;
  participantId: string;
  role: "HOST" | "GUEST";
};

const eventHits = new Map<string, { count: number; resetAt: number }>();

function throttle(socketId: string, event: string, limit = 20): boolean {
  const key = `${socketId}:${event}`;
  const now = Date.now();
  const current = eventHits.get(key);
  if (!current || current.resetAt < now) {
    eventHits.set(key, { count: 1, resetAt: now + 10_000 });
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

export function attachSockets(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: resolveCorsOrigin,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = String(socket.handshake.auth?.token ?? "");
      const actor = await sessions.authenticate(token);
      socket.data = {
        token,
        sessionId: actor.sessionId,
        participantId: actor.id,
        role: actor.role,
      } satisfies SocketData;
      next();
    } catch (error) {
      next(error instanceof Error ? error : new Error("unauthorized"));
    }
  });

  io.on("connection", async (socket) => {
    const data = socket.data as SocketData;
    const room = `session:${data.sessionId}`;
    await socket.join(room);
    await sessions.markPresence(data.participantId, true);

    const snapshot = await sessions.buildSnapshot(data.sessionId, data.participantId);
    socket.emit("session:state", snapshot);
    socket.to(room).emit("participant:joined", snapshot.me);

    const replyError = (error: unknown) => {
      const message = error instanceof AppError ? error.message : "Falha ao processar evento";
      const code = error instanceof AppError ? error.code : "SOCKET_ERROR";
      socket.emit("session:error", { code, message });
      logger.warn({ err: error, eventSocket: socket.id }, "socket_event_error");
    };

    const broadcastSnapshot = async () => {
      const sockets = await io.in(room).fetchSockets();
      await Promise.all(
        sockets.map(async (client) => {
          const clientData = client.data as SocketData;
          const state = await sessions.buildSnapshot(clientData.sessionId, clientData.participantId);
          client.emit("session:state", state);
          client.emit("queue:updated", state.queue);
          client.emit("player:state", state.playback);
        }),
      );
      io.to(room).emit(
        "session:participants",
        (await sessions.buildSnapshot(data.sessionId, data.participantId)).participants,
      );
    };

    await broadcastSnapshot();

    socket.on("session:join", async () => {
      try {
        if (!throttle(socket.id, "session:join")) return;
        const state = await sessions.buildSnapshot(data.sessionId, data.participantId);
        socket.emit("session:state", state);
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("session:leave", async () => {
      try {
        if (data.role === "HOST") {
          socket.emit("session:error", { code: "FORBIDDEN", message: "O anfitrião deve encerrar a sessão" });
          return;
        }
        await sessions.leave(data.token);
        socket.to(room).emit("participant:left", { id: data.participantId });
        await socket.leave(room);
        await broadcastSnapshot();
        socket.disconnect(true);
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("session:close", async () => {
      try {
        if (!throttle(socket.id, "session:close", 5)) return;
        await sessions.close(data.token);
        io.to(room).emit("session:close", { sessionId: data.sessionId });
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("queue:add", async (payload: unknown) => {
      try {
        if (!throttle(socket.id, "queue:add")) return;
        const body = addTrackSchema.parse(payload);
        await queue.add(data.token, body.youtubeVideoId);
        await broadcastSnapshot();
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("queue:remove", async (payload: { queueItemId?: string }) => {
      try {
        if (!throttle(socket.id, "queue:remove")) return;
        if (!payload?.queueItemId) throw new AppError("queueItemId obrigatório", 400, "VALIDATION_ERROR");
        await queue.remove(data.token, payload.queueItemId);
        await broadcastSnapshot();
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("queue:reorder", async (payload: unknown) => {
      try {
        if (!throttle(socket.id, "queue:reorder", 10)) return;
        const body = reorderSchema.parse(payload);
        await queue.reorder(data.token, body.orderedIds);
        await broadcastSnapshot();
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("queue:play", async (payload: { queueItemId?: string }) => {
      try {
        if (!throttle(socket.id, "queue:play", 10)) return;
        if (!payload?.queueItemId) throw new AppError("queueItemId obrigatório", 400, "VALIDATION_ERROR");
        await queue.playItem(data.token, payload.queueItemId);
        await broadcastSnapshot();
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("track:vote", async (payload: { queueItemId?: string }) => {
      try {
        if (!throttle(socket.id, "track:vote", 30)) return;
        if (!payload?.queueItemId) throw new AppError("queueItemId obrigatório", 400, "VALIDATION_ERROR");
        await queue.vote(data.token, payload.queueItemId);
        await broadcastSnapshot();
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("player:play", async () => {
      try {
        if (!throttle(socket.id, "player:play", 15)) return;
        await playback.play(data.token);
        await broadcastSnapshot();
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("player:pause", async () => {
      try {
        if (!throttle(socket.id, "player:pause", 15)) return;
        const result = await playback.pause(data.token);
        io.to(room).emit("player:pause", result.playback);
        io.to(room).emit("player:state", result.playback);
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("player:next", async () => {
      try {
        if (!throttle(socket.id, "player:next", 15)) return;
        await playback.next(data.token);
        await broadcastSnapshot();
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("player:previous", async () => {
      try {
        if (!throttle(socket.id, "player:previous", 10)) return;
        await playback.previous(data.token);
        await broadcastSnapshot();
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("player:state", async (payload: Partial<{ positionSeconds: number; durationSeconds: number; volume: number; status: "playing" | "paused" | "idle" }>) => {
      try {
        if (!throttle(socket.id, "player:state", 40)) return;
        const result = await playback.updateState(data.token, payload ?? {});
        socket.to(room).emit("player:state", result.playback);
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("player:error", async (payload: { queueItemId?: string; reason?: string }) => {
      try {
        if (!payload?.queueItemId) return;
        const result = await playback.reportError(data.token, payload.queueItemId, payload.reason ?? "unavailable");
        io.to(room).emit("player:error", { queueItemId: payload.queueItemId, reason: payload.reason });
        await broadcastSnapshot();
        void result;
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("session:settings", async (payload: unknown) => {
      try {
        const body = settingsSchema.parse(payload);
        await sessions.updateSettings(data.token, body);
        await broadcastSnapshot();
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("participant:block", async (payload: { participantId?: string; blocked?: boolean }) => {
      try {
        if (!payload?.participantId) return;
        await sessions.blockParticipant(data.token, payload.participantId, Boolean(payload.blocked));
        const sockets = await io.in(room).fetchSockets();
        for (const client of sockets) {
          const clientData = client.data as SocketData;
          if (clientData.participantId === payload.participantId && payload.blocked) {
            client.emit("session:error", { code: "BLOCKED", message: "Você foi bloqueado pelo anfitrião" });
            client.disconnect(true);
          }
        }
        await broadcastSnapshot();
      } catch (error) {
        replyError(error);
      }
    });

    socket.on("disconnect", async () => {
      try {
        await sessions.markPresence(data.participantId, false);
        socket.to(room).emit("participant:left", { id: data.participantId, disconnected: true });
        await broadcastSnapshot();
      } catch (error) {
        logger.warn({ err: error }, "disconnect_cleanup_failed");
      }
    });
  });

  return io;
}
