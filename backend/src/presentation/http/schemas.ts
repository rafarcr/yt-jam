import { z } from "zod";

export const createSessionSchema = z.object({
  name: z.string().min(2).max(60),
  hostName: z.string().min(2).max(40),
  isPublic: z.boolean(),
  password: z.string().min(4).max(72).optional(),
  queueMode: z.enum(["FIFO", "VOTES"]).optional(),
  maxTracksPerParticipant: z.number().int().min(1).max(30).optional(),
  allowGuestAdd: z.boolean().optional(),
  allowGuestVote: z.boolean().optional(),
  allowGuestRemoveOwn: z.boolean().optional(),
  allowGuestSearch: z.boolean().optional(),
});

export const joinSessionSchema = z.object({
  displayName: z.string().min(2).max(40),
  password: z.string().max(72).optional(),
});

export const searchSchema = z.object({
  q: z.string().min(1).max(120),
});

export const queuePlaylistSchema = z.object({
  ids: z.string().min(11).max(600),
});

export const addTrackSchema = z.object({
  youtubeVideoId: z.string().regex(/^[a-zA-Z0-9_-]{11}$/),
});

export const reorderSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1),
});

export const settingsSchema = z.object({
  name: z.string().min(2).max(60).optional(),
  queueMode: z.enum(["FIFO", "VOTES"]).optional(),
  maxTracksPerParticipant: z.number().int().min(1).max(30).optional(),
  allowGuestAdd: z.boolean().optional(),
  allowGuestVote: z.boolean().optional(),
  allowGuestRemoveOwn: z.boolean().optional(),
  allowGuestSearch: z.boolean().optional(),
});

export const blockSchema = z.object({
  blocked: z.boolean(),
});
