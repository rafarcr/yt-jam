import { Router } from "express";
import rateLimit from "express-rate-limit";
import { prisma } from "../../infrastructure/prisma.js";
import { redis } from "../../infrastructure/redis.js";
import { SessionService } from "../../application/session-service.js";
import { QueueService } from "../../application/queue-service.js";
import { YoutubeClient } from "../../infrastructure/youtube-client.js";
import { normalizeSearchQuery } from "../../domain/queue.js";
import { asyncHandler } from "./async-handler.js";
import {
  requireToken,
  validateBody,
  validateQuery,
  type AuthedRequest,
} from "./middleware.js";
import {
  addTrackSchema,
  blockSchema,
  createSessionSchema,
  joinSessionSchema,
  reorderSchema,
  queuePlaylistSchema,
  searchSchema,
  settingsSchema,
} from "./schemas.js";
import { assertHost } from "../../domain/permissions.js";

const sessions = new SessionService();
const queue = new QueueService();
const youtube = new YoutubeClient();

const searchLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

export const apiRouter = Router();

apiRouter.get(
  "/health",
  asyncHandler(async (_req, res) => {
    const db = await prisma.$queryRaw`SELECT 1`;
    const pong = await redis.ping();
    res.json({
      status: "ok",
      db: Boolean(db),
      redis: pong === "PONG",
      timestamp: new Date().toISOString(),
    });
  }),
);

apiRouter.post(
  "/sessions",
  validateBody(createSessionSchema),
  asyncHandler(async (req, res) => {
    const created = await sessions.create(req.body);
    res.status(201).json(created);
  }),
);

apiRouter.get(
  "/sessions/:code",
  asyncHandler(async (req, res) => {
    res.json(await sessions.preview(req.params.code ?? ""));
  }),
);

apiRouter.post(
  "/sessions/:code/join",
  validateBody(joinSessionSchema),
  asyncHandler(async (req, res) => {
    const joined = await sessions.join(req.params.code ?? "", req.body.displayName, req.body.password);
    res.status(201).json(joined);
  }),
);

apiRouter.get(
  "/session/state",
  requireToken,
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json(await sessions.snapshot(req.sessionToken!));
  }),
);

apiRouter.patch(
  "/session/settings",
  requireToken,
  validateBody(settingsSchema),
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json(await sessions.updateSettings(req.sessionToken!, req.body));
  }),
);

apiRouter.post(
  "/session/close",
  requireToken,
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json(await sessions.close(req.sessionToken!));
  }),
);

apiRouter.post(
  "/session/leave",
  requireToken,
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json(await sessions.leave(req.sessionToken!));
  }),
);

apiRouter.post(
  "/session/participants/:id/block",
  requireToken,
  validateBody(blockSchema),
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json(await sessions.blockParticipant(req.sessionToken!, req.params.id ?? "", req.body.blocked));
  }),
);

apiRouter.get(
  "/youtube/search",
  requireToken,
  searchLimiter,
  validateQuery(searchSchema),
  asyncHandler(async (req: AuthedRequest, res) => {
    const query = normalizeSearchQuery(String(req.query.q ?? ""));
    res.json({ results: await queue.search(req.sessionToken!, query) });
  }),
);

apiRouter.get(
  "/youtube/queue-playlist",
  requireToken,
  searchLimiter,
  validateQuery(queuePlaylistSchema),
  asyncHandler(async (req: AuthedRequest, res) => {
    const actor = await sessions.authenticate(req.sessionToken!);
    assertHost(actor);
    const ids = String(req.query.ids ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    res.json(await youtube.resolveQueuePlaylist(ids));
  }),
);

apiRouter.post(
  "/queue",
  requireToken,
  validateBody(addTrackSchema),
  asyncHandler(async (req: AuthedRequest, res) => {
    res.status(201).json(await queue.add(req.sessionToken!, req.body.youtubeVideoId));
  }),
);

apiRouter.delete(
  "/queue/:id",
  requireToken,
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json(await queue.remove(req.sessionToken!, req.params.id ?? ""));
  }),
);

apiRouter.post(
  "/queue/reorder",
  requireToken,
  validateBody(reorderSchema),
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json(await queue.reorder(req.sessionToken!, req.body.orderedIds));
  }),
);

apiRouter.post(
  "/queue/:id/vote",
  requireToken,
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json(await queue.vote(req.sessionToken!, req.params.id ?? ""));
  }),
);

apiRouter.post(
  "/queue/:id/play",
  requireToken,
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json(await queue.playItem(req.sessionToken!, req.params.id ?? ""));
  }),
);

apiRouter.get(
  "/youtube/videos/:id",
  requireToken,
  asyncHandler(async (req, res) => {
    res.json(await youtube.getVideo(req.params.id ?? ""));
  }),
);
