import { ParticipantRole } from "@prisma/client";
import { ForbiddenError } from "./errors.js";

export type PermissionSettings = {
  allowGuestAdd: boolean;
  allowGuestVote: boolean;
  allowGuestRemoveOwn: boolean;
  allowGuestSearch: boolean;
};

export type Actor = {
  id: string;
  role: ParticipantRole;
  isBlocked: boolean;
};

export function assertActive(actor: Actor): void {
  if (actor.isBlocked) {
    throw new ForbiddenError("Participante bloqueado");
  }
}

export function isHost(actor: Actor): boolean {
  return actor.role === "HOST";
}

export function assertHost(actor: Actor): void {
  assertActive(actor);
  if (!isHost(actor)) {
    throw new ForbiddenError("Apenas o anfitrião pode executar esta ação");
  }
}

export function assertCanSearch(actor: Actor, settings: PermissionSettings): void {
  assertActive(actor);
  if (!isHost(actor) && !settings.allowGuestSearch) {
    throw new ForbiddenError("Pesquisa desabilitada para participantes");
  }
}

export function assertCanAdd(actor: Actor, settings: PermissionSettings): void {
  assertActive(actor);
  if (!isHost(actor) && !settings.allowGuestAdd) {
    throw new ForbiddenError("Inclusão de músicas desabilitada para participantes");
  }
}

export function assertCanVote(actor: Actor, settings: PermissionSettings): void {
  assertActive(actor);
  if (!isHost(actor) && !settings.allowGuestVote) {
    throw new ForbiddenError("Votação desabilitada para participantes");
  }
}

export function assertCanRemove(
  actor: Actor,
  settings: PermissionSettings,
  addedByParticipantId: string,
): void {
  assertActive(actor);
  if (isHost(actor)) return;
  if (settings.allowGuestRemoveOwn && addedByParticipantId === actor.id) return;
  throw new ForbiddenError("Você só pode remover músicas adicionadas por você");
}
