import { z } from "zod";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
dotenv.config({ path: path.join(rootDir, ".env") });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  FRONTEND_ORIGIN: z.string().default("http://localhost:5173"),
  PUBLIC_APP_URL: z.string().default("http://localhost:5173"),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  SESSION_TOKEN_PEPPER: z.string().min(16).default("dev-pepper-change-me-now"),
  BCRYPT_ROUNDS: z.coerce.number().default(10),
  YOUTUBE_API_KEY: z.string().optional().default(""),
  YOUTUBE_DAILY_QUOTA_LIMIT: z.coerce.number().default(9000),
  YOUTUBE_SEARCH_CACHE_TTL_SECONDS: z.coerce.number().default(600),
  YOUTUBE_MAX_RESULTS: z.coerce.number().default(12),
});

export const env = envSchema.parse(process.env);
