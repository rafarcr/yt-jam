import { describe, expect, it } from "vitest";
import { nextPosition, normalizeSearchQuery, parseIsoDuration, sortQueue } from "../../src/domain/queue.js";
import { sanitizeSessionCode, sanitizeText } from "../../src/domain/sanitize.js";
import {
  assertCanAdd,
  assertCanRemove,
  assertCanVote,
  assertHost,
} from "../../src/domain/permissions.js";

describe("queue domain", () => {
  it("ordena por FIFO usando position", () => {
    const items = [
      { id: "b", position: 2, voteCount: 9, createdAt: new Date("2026-01-02") },
      { id: "a", position: 1, voteCount: 0, createdAt: new Date("2026-01-01") },
    ];
    expect(sortQueue(items, "FIFO").map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("ordena por votos e desempata por inclusão", () => {
    const items = [
      { id: "a", position: 1, voteCount: 1, createdAt: new Date("2026-01-01") },
      { id: "b", position: 2, voteCount: 3, createdAt: new Date("2026-01-02") },
      { id: "c", position: 3, voteCount: 3, createdAt: new Date("2026-01-01") },
    ];
    expect(sortQueue(items, "VOTES").map((item) => item.id)).toEqual(["c", "b", "a"]);
  });

  it("calcula próxima posição e duração ISO 8601", () => {
    expect(nextPosition([])).toBe(1);
    expect(nextPosition([{ position: 2 }, { position: 5 }])).toBe(6);
    expect(parseIsoDuration("PT4M13S")).toBe(253);
    expect(parseIsoDuration("PT1H2M3S")).toBe(3723);
  });

  it("normaliza busca e sanitiza entradas", () => {
    expect(normalizeSearchQuery("  daft   punk  ")).toBe("daft punk");
    expect(sanitizeText("  Ana\n ")).toBe("Ana");
    expect(sanitizeSessionCode("ab-12xy")).toBe("AB12XY");
  });
});

describe("permissions", () => {
  const guest = { id: "g1", role: "GUEST" as const, isBlocked: false };
  const host = { id: "h1", role: "HOST" as const, isBlocked: false };
  const settings = {
    allowGuestAdd: true,
    allowGuestVote: true,
    allowGuestRemoveOwn: true,
    allowGuestSearch: true,
  };

  it("bloqueia ações de convidado quando a permissão está desligada", () => {
    expect(() => assertCanAdd(guest, { ...settings, allowGuestAdd: false })).toThrow();
    expect(() => assertCanVote(guest, { ...settings, allowGuestVote: false })).toThrow();
    expect(() => assertHost(guest)).toThrow();
    expect(() => assertHost(host)).not.toThrow();
  });

  it("permite que o convidado remova apenas a própria música", () => {
    expect(() => assertCanRemove(guest, settings, "g1")).not.toThrow();
    expect(() => assertCanRemove(guest, settings, "other")).toThrow();
    expect(() => assertCanRemove(host, settings, "other")).not.toThrow();
  });
});
