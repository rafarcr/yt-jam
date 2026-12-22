import bcrypt from "bcryptjs";
import { prisma } from "../infrastructure/prisma.js";
import { env } from "../config/env.js";
import { createSessionCode, createSessionToken, hashToken } from "../infrastructure/tokens.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "../domain/errors.js";
import { sanitizeSessionCode, sanitizeText } from "../domain/sanitize.js";
import { assertHost } from "../domain/permissions.js";
import { sortQueue } from "../domain/queue.js";
import { PlaybackStore } from "./playback-store.js";
import {
  mapHistory,
  mapParticipant,
  mapQueueItem,
  mapSessionPublic,
  mapSettings,
  type SessionSnapshot,
} from "./mappers.js";

const playbackStore = new PlaybackStore();

export type CreateSessionInput = {
  name: string;
  hostName: string;
  isPublic: boolean;
  password?: string;
  queueMode?: "FIFO" | "VOTES";
  maxTracksPerParticipant?: number;
  allowGuestAdd?: boolean;
  allowGuestVote?: boolean;
  allowGuestRemoveOwn?: boolean;
  allowGuestSearch?: boolean;
};

export class SessionService {
  async create(input: CreateSessionInput) {
    const name = sanitizeText(input.name, 60);
    const hostName = sanitizeText(input.hostName, 40);
    if (name.length < 2) throw new ValidationError("Nome da sessão inválido");
    if (hostName.length < 2) throw new ValidationError("Nome do anfitrião inválido");
    if (!input.isPublic && (!input.password || input.password.length < 4)) {
      throw new ValidationError("Sessões protegidas exigem senha com pelo menos 4 caracteres");
    }

    const { token, hash } = createSessionToken();
    const passwordHash = input.isPublic ? null : await bcrypt.hash(input.password!, env.BCRYPT_ROUNDS);

    let code = createSessionCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const exists = await prisma.session.findUnique({ where: { code } });
      if (!exists) break;
      code = createSessionCode();
    }

    const session = await prisma.session.create({
      data: {
        name,
        code,
        isPublic: input.isPublic,
        passwordHash,
        settings: {
          create: {
            queueMode: input.queueMode ?? "FIFO",
            maxTracksPerParticipant: input.maxTracksPerParticipant ?? 5,
            allowGuestAdd: input.allowGuestAdd ?? true,
            allowGuestVote: input.allowGuestVote ?? true,
            allowGuestRemoveOwn: input.allowGuestRemoveOwn ?? true,
            allowGuestSearch: input.allowGuestSearch ?? true,
          },
        },
        participants: {
          create: {
            displayName: hostName,
            role: "HOST",
            tokenHash: hash,
            isConnected: false,
          },
        },
      },
      include: { participants: true, settings: true },
    });

    const host = session.participants[0]!;
    return {
      token,
      session: {
        ...mapSessionPublic(session),
        inviteUrl: this.inviteUrl(session.code),
      },
      me: mapParticipant(host),
      settings: mapSettings(session.settings!),
    };
  }

  async preview(code: string) {
    const session = await this.findByCode(code);
    return {
      ...mapSessionPublic(session),
      inviteUrl: this.inviteUrl(session.code),
    };
  }

  async join(code: string, displayName: string, password?: string) {
    const session = await this.findByCode(code);
    if (session.status !== "ACTIVE") {
      throw new ConflictError("Esta sessão já foi encerrada");
    }
    if (session.passwordHash) {
      if (!password || !(await bcrypt.compare(password, session.passwordHash))) {
        throw new UnauthorizedError("Senha da sessão inválida");
      }
    }

    const name = sanitizeText(displayName, 40);
    if (name.length < 2) throw new ValidationError("Informe um nome com pelo menos 2 caracteres");

    const { token, hash } = createSessionToken();
    const participant = await prisma.participant.create({
      data: {
        sessionId: session.id,
        displayName: name,
        role: "GUEST",
        tokenHash: hash,
      },
    });

    return {
      token,
      session: { ...mapSessionPublic(session), inviteUrl: this.inviteUrl(session.code) },
      me: mapParticipant(participant),
    };
  }

  async authenticate(token: string) {
    if (!token) throw new UnauthorizedError();
    const participant = await prisma.participant.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { session: { include: { settings: true } } },
    });
    if (!participant) throw new UnauthorizedError("Token de sessão inválido");
    if (participant.session.status !== "ACTIVE") {
      throw new ConflictError("Esta sessão já foi encerrada");
    }
    if (participant.isBlocked) throw new ForbiddenError("Participante bloqueado");
    if (!participant.session.settings) throw new NotFoundError("Configurações ausentes");
    return participant;
  }

  async snapshot(token: string): Promise<SessionSnapshot> {
    const actor = await this.authenticate(token);
    return this.buildSnapshot(actor.sessionId, actor.id);
  }

  async buildSnapshot(sessionId: string, actorId: string): Promise<SessionSnapshot> {
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      include: {
        settings: true,
        participants: { orderBy: { createdAt: "asc" } },
        queueItems: {
          where: { status: { in: ["QUEUED", "PLAYING"] } },
          include: { track: true, addedBy: true, votes: true },
        },
        history: {
          include: { track: true },
          orderBy: { startedAt: "desc" },
          take: 40,
        },
      },
    });
    if (!session || !session.settings) throw new NotFoundError("Sessão não encontrada");

    const me = session.participants.find((item) => item.id === actorId);
    if (!me) throw new UnauthorizedError();

    const queued = session.queueItems.filter((item) => item.status === "QUEUED");
    const playing = session.queueItems.find((item) => item.status === "PLAYING") ?? null;
    const ordered = sortQueue(queued, session.settings.queueMode);

    return {
      session: { ...mapSessionPublic(session), inviteUrl: this.inviteUrl(session.code) },
      settings: mapSettings(session.settings),
      me: mapParticipant(me),
      participants: session.participants.map(mapParticipant),
      queue: ordered.map((item) => mapQueueItem(item, actorId)),
      nowPlaying: playing ? mapQueueItem(playing, actorId) : null,
      playback: await playbackStore.get(session.id),
      history: session.history.map(mapHistory),
    };
  }

  async updateSettings(
    token: string,
    patch: Partial<{
      queueMode: "FIFO" | "VOTES";
      maxTracksPerParticipant: number;
      allowGuestAdd: boolean;
      allowGuestVote: boolean;
      allowGuestRemoveOwn: boolean;
      allowGuestSearch: boolean;
      name: string;
    }>,
  ) {
    const actor = await this.authenticate(token);
    assertHost(actor);
    if (patch.name) {
      await prisma.session.update({
        where: { id: actor.sessionId },
        data: { name: sanitizeText(patch.name, 60) },
      });
    }
    await prisma.sessionSettings.update({
      where: { sessionId: actor.sessionId },
      data: {
        queueMode: patch.queueMode,
        maxTracksPerParticipant: patch.maxTracksPerParticipant,
        allowGuestAdd: patch.allowGuestAdd,
        allowGuestVote: patch.allowGuestVote,
        allowGuestRemoveOwn: patch.allowGuestRemoveOwn,
        allowGuestSearch: patch.allowGuestSearch,
      },
    });
    return this.buildSnapshot(actor.sessionId, actor.id);
  }

  async close(token: string) {
    const actor = await this.authenticate(token);
    assertHost(actor);
    await prisma.session.update({
      where: { id: actor.sessionId },
      data: { status: "CLOSED" },
    });
    await playbackStore.clear(actor.sessionId);
    return { sessionId: actor.sessionId };
  }

  async blockParticipant(token: string, participantId: string, blocked: boolean) {
    const actor = await this.authenticate(token);
    assertHost(actor);
    const target = await prisma.participant.findFirst({
      where: { id: participantId, sessionId: actor.sessionId },
    });
    if (!target) throw new NotFoundError("Participante não encontrado");
    if (target.role === "HOST") throw new ForbiddenError("O anfitrião não pode ser bloqueado");
    await prisma.participant.update({
      where: { id: participantId },
      data: { isBlocked: blocked, isConnected: blocked ? false : target.isConnected },
    });
    return this.buildSnapshot(actor.sessionId, actor.id);
  }

  async leave(token: string) {
    const actor = await this.authenticate(token);
    if (actor.role === "HOST") {
      throw new ForbiddenError("O anfitrião deve encerrar a sessão");
    }
    await prisma.participant.update({
      where: { id: actor.id },
      data: { isConnected: false, lastSeenAt: new Date() },
    });
    return { sessionId: actor.sessionId, participantId: actor.id };
  }

  async markPresence(participantId: string, connected: boolean) {
    await prisma.participant.update({
      where: { id: participantId },
      data: { isConnected: connected, lastSeenAt: new Date() },
    });
  }

  inviteUrl(code: string): string {
    return `${env.PUBLIC_APP_URL.replace(/\/$/, "")}/join/${code}`;
  }

  private async findByCode(code: string) {
    const normalized = sanitizeSessionCode(code);
    const session = await prisma.session.findUnique({ where: { code: normalized } });
    if (!session) throw new NotFoundError("Sessão não encontrada");
    return session;
  }
}
