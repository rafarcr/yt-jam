import type { Participant, QueueItem, Session, SessionSettings, Track, PlaybackHistory } from "@prisma/client";
import type { PlaybackState } from "./playback-store.js";

export type QueueItemDto = {
  id: string;
  youtubeVideoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationSeconds: number;
  addedByParticipantId: string;
  addedByName: string;
  createdAt: string;
  voteCount: number;
  position: number;
  status: QueueItem["status"];
  votedByMe: boolean;
};

export function mapQueueItem(
  item: QueueItem & { track: Track; addedBy: Participant; votes?: { participantId: string }[] },
  actorId?: string,
): QueueItemDto {
  return {
    id: item.id,
    youtubeVideoId: item.track.youtubeVideoId,
    title: item.track.title,
    channelTitle: item.track.channelTitle,
    thumbnailUrl: item.track.thumbnailUrl,
    durationSeconds: item.track.durationSeconds,
    addedByParticipantId: item.addedByParticipantId,
    addedByName: item.addedBy.displayName,
    createdAt: item.createdAt.toISOString(),
    voteCount: item.voteCount,
    position: item.position,
    status: item.status,
    votedByMe: Boolean(actorId && item.votes?.some((vote) => vote.participantId === actorId)),
  };
}

export function mapParticipant(participant: Participant) {
  return {
    id: participant.id,
    displayName: participant.displayName,
    role: participant.role,
    isBlocked: participant.isBlocked,
    isConnected: participant.isConnected,
    lastSeenAt: participant.lastSeenAt.toISOString(),
  };
}

export function mapSettings(settings: SessionSettings) {
  return {
    queueMode: settings.queueMode,
    maxTracksPerParticipant: settings.maxTracksPerParticipant,
    allowGuestAdd: settings.allowGuestAdd,
    allowGuestVote: settings.allowGuestVote,
    allowGuestRemoveOwn: settings.allowGuestRemoveOwn,
    allowGuestSearch: settings.allowGuestSearch,
  };
}

export function mapSessionPublic(session: Session) {
  return {
    id: session.id,
    name: session.name,
    code: session.code,
    isPublic: session.isPublic,
    status: session.status,
    requiresPassword: Boolean(session.passwordHash),
  };
}

export function mapHistory(
  entry: PlaybackHistory & { track: Track },
) {
  return {
    id: entry.id,
    youtubeVideoId: entry.track.youtubeVideoId,
    title: entry.track.title,
    channelTitle: entry.track.channelTitle,
    thumbnailUrl: entry.track.thumbnailUrl,
    durationSeconds: entry.track.durationSeconds,
    startedAt: entry.startedAt.toISOString(),
    endedAt: entry.endedAt?.toISOString() ?? null,
  };
}

export type SessionSnapshot = {
  session: ReturnType<typeof mapSessionPublic> & { inviteUrl: string };
  settings: ReturnType<typeof mapSettings>;
  me: ReturnType<typeof mapParticipant>;
  participants: ReturnType<typeof mapParticipant>[];
  queue: QueueItemDto[];
  nowPlaying: QueueItemDto | null;
  playback: PlaybackState;
  history: ReturnType<typeof mapHistory>[];
};
