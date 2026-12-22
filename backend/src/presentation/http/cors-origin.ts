import { env } from "../../config/env.js";

export function resolveCorsOrigin(
  origin: string | undefined,
  callback: (error: Error | null, allow?: boolean) => void,
) {
  if (!origin) {
    callback(null, true);
    return;
  }

  const allowed = env.FRONTEND_ORIGIN.split(",").map((item) => item.trim()).filter(Boolean);
  if (allowed.includes("*") || allowed.includes(origin)) {
    callback(null, true);
    return;
  }

  callback(new Error("Origem não permitida pelo CORS"));
}
