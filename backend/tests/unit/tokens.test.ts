import { describe, expect, it } from "vitest";
import { createSessionCode, createSessionToken, hashToken } from "../../src/infrastructure/tokens.js";

describe("tokens", () => {
  it("gera código de sessão legível", () => {
    const code = createSessionCode();
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
  });

  it("gera token opaco e hash estável", () => {
    const { token, hash } = createSessionToken();
    expect(token.length).toBeGreaterThan(20);
    expect(hashToken(token)).toBe(hash);
    expect(hashToken("outro")).not.toBe(hash);
  });
});
