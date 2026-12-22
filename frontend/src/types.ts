export type QueueMode = "FIFO" | "VOTES";
export type Role = "HOST" | "GUEST";

export type Participant = {
  id: string;
  displayName: string;
  role: Role;
  isBlocked: boolean;
  isConnected: boolean;
  lastSeenAt: string;
};

export type QueueItem = {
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
  status: string;
  votedByMe: boolean;
};

export type PlaybackState = {
  queueItemId: string | null;
  youtubeVideoId: string | null;
  status: "idle" | "playing" | "paused";
  positionSeconds: number;
  durationSeconds: number;
  volume: number;
  updatedAt: string;
};

export type SessionSettings = {
  queueMode: QueueMode;
  maxTracksPerParticipant: number;
  allowGuestAdd: boolean;
  allowGuestVote: boolean;
  allowGuestRemoveOwn: boolean;
  allowGuestSearch: boolean;
};

export type SessionSnapshot = {
  session: {
    id: string;
    name: string;
    code: string;
    isPublic: boolean;
    status: string;
    requiresPassword: boolean;
    inviteUrl: string;
  };
  settings: SessionSettings;
  me: Participant;
  participants: Participant[];
  queue: QueueItem[];
  nowPlaying: QueueItem | null;
  playback: PlaybackState;
  history: Array<{
    id: string;
    youtubeVideoId: string;
    title: string;
    channelTitle: string;
    thumbnailUrl: string;
    durationSeconds: number;
    startedAt: string;
    endedAt: string | null;
  }>;
};

export type SearchResult = {
  youtubeVideoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationSeconds: number;
};

export type StoredAuth = {
  token: string;
  code: string;
  role: Role;
};
