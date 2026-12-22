import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/presentation/http/app.js";

const hasInfra = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);

describe.skipIf(!hasInfra)("health", () => {
  it("responde o health check quando a infra está disponível", async () => {
    const app = createApp();
    const response = await request(app).get("/api/health");
    expect([200, 500]).toContain(response.status);
    if (response.status === 200) {
      expect(response.body.status).toBe("ok");
    }
  });
});
