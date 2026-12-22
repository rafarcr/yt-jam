const API_URL = import.meta.env.VITE_API_URL || "";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(data?.error?.message ?? "Falha na requisição", response.status, data?.error?.code);
  }
  return data as T;
}

export const api = {
  createSession: (body: unknown) => request("/api/sessions", { method: "POST", body: JSON.stringify(body) }),
  previewSession: (code: string) => request(`/api/sessions/${code}`),
  joinSession: (code: string, body: unknown) =>
    request(`/api/sessions/${code}/join`, { method: "POST", body: JSON.stringify(body) }),
  state: (token: string) => request("/api/session/state", {}, token),
  search: (token: string, q: string) =>
    request<{ results: import("../types").SearchResult[] }>(
      `/api/youtube/search?q=${encodeURIComponent(q)}`,
      {},
      token,
    ),
  queuePlaylist: (token: string, ids: string[]) =>
    request<{ videoId: string; playlistId: string | null; musicUrl: string; videoIds: string[] }>(
      `/api/youtube/queue-playlist?ids=${encodeURIComponent(ids.join(","))}`,
      {},
      token,
    ),
};
