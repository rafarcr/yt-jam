import type { StoredAuth } from "../types";

const KEY = "jam.auth";

export function saveAuth(auth: StoredAuth): void {
  sessionStorage.setItem(KEY, JSON.stringify(auth));
}

export function loadAuth(): StoredAuth | null {
  const raw = sessionStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredAuth;
  } catch {
    return null;
  }
}

export function clearAuth(): void {
  sessionStorage.removeItem(KEY);
}
