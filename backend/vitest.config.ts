import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://jam:jam@localhost:5432/yt_music_jam?schema=public",
      REDIS_URL: process.env.REDIS_URL ?? "redis://localhost:6379",
      SESSION_TOKEN_PEPPER: process.env.SESSION_TOKEN_PEPPER ?? "test-pepper-change-me",
    },
    coverage: {
      reporter: ["text", "html"],
    },
  },
});
