import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/presentation/http/app.js";
import { connectRedis } from "../../src/infrastructure/redis.js";
import { prisma } from "../../src/infrastructure/prisma.js";

const hasInfra = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);

describe.skipIf(!hasInfra)("sessions", () => {
  it("cria sessão, permite entrada e devolve snapshot autenticado", async () => {
    await connectRedis();
    await prisma.$connect();
    const app = createApp();

    const created = await request(app).post("/api/sessions").send({
      name: "Teste integração",
      hostName: "Host",
      isPublic: true,
    });
    expect(created.status).toBe(201);
    expect(created.body.session.code).toHaveLength(6);

    const joined = await request(app)
      .post(`/api/sessions/${created.body.session.code}/join`)
      .send({ displayName: "Guest" });
    expect(joined.status).toBe(201);

    const state = await request(app)
      .get("/api/session/state")
      .set("Authorization", `Bearer ${created.body.token}`);
    expect(state.status).toBe(200);
    expect(state.body.participants.length).toBeGreaterThanOrEqual(2);
  });
});
