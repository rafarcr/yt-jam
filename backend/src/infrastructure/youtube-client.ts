import { env } from "../config/env.js";
import { AppError, QuotaExceededError, ValidationError } from "../domain/errors.js";
import { parseIsoDuration } from "../domain/queue.js";
import { redis } from "./redis.js";
import { logger } from "./logger.js";

export type YoutubeSearchResult = {
  youtubeVideoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationSeconds: number;
};

const SEARCH_COST = 100;
const VIDEOS_COST = 1;

type YoutubeSearchResponse = {
  items?: Array<{
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      channelTitle?: string;
      thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
    };
  }>;
  error?: { errors?: Array<{ reason?: string }>; message?: string };
};

type YoutubeVideosResponse = {
  items?: Array<{
    id?: string;
    contentDetails?: { duration?: string };
    status?: { embeddable?: boolean };
  }>;
  error?: { errors?: Array<{ reason?: string }>; message?: string };
};

const VIDEO_ID = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID = /^[a-zA-Z0-9_-]{10,}$/;

export type YoutubeQueuePlaylist = {
  videoId: string;
  playlistId: string | null;
  musicUrl: string;
  videoIds: string[];
};

export function parseTemporaryPlaylistLocation(location: string | null): { videoId: string; playlistId: string } | null {
  if (!location) return null;
  try {
    const url = new URL(location, "https://www.youtube.com");
    const videoId = url.searchParams.get("v") ?? "";
    const playlistId = url.searchParams.get("list") ?? "";
    if (!VIDEO_ID.test(videoId) || !PLAYLIST_ID.test(playlistId)) return null;
    return { videoId, playlistId };
  } catch {
    return null;
  }
}

export class YoutubeClient {
  async resolveQueuePlaylist(videoIds: string[]): Promise<YoutubeQueuePlaylist> {
    const uniqueIds = [...new Set(videoIds.map((id) => id.trim()).filter((id) => VIDEO_ID.test(id)))].slice(0, 50);
    if (uniqueIds.length === 0) {
      throw new ValidationError("Informe ao menos uma música válida para a fila");
    }

    const firstId = uniqueIds[0]!;
    if (uniqueIds.length === 1) {
      return {
        videoId: firstId,
        playlistId: null,
        musicUrl: `https://music.youtube.com/watch?v=${firstId}`,
        videoIds: uniqueIds,
      };
    }

    const cacheKey = `yt:queue-playlist:${uniqueIds.join(",")}`;
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached) as YoutubeQueuePlaylist;

    const response = await fetch(`https://www.youtube.com/watch_videos?video_ids=${uniqueIds.join(",")}`, {
      redirect: "manual",
      headers: { "Accept-Language": "pt-BR,pt;q=0.9" },
    });
    const parsed = parseTemporaryPlaylistLocation(response.headers.get("location"));
    if (!parsed) {
      logger.warn({ status: response.status }, "youtube_queue_playlist_unresolved");
      return {
        videoId: firstId,
        playlistId: null,
        musicUrl: `https://music.youtube.com/watch?v=${firstId}`,
        videoIds: uniqueIds,
      };
    }

    const result: YoutubeQueuePlaylist = {
      videoId: parsed.videoId,
      playlistId: parsed.playlistId,
      musicUrl: `https://music.youtube.com/watch?v=${parsed.videoId}&list=${parsed.playlistId}`,
      videoIds: uniqueIds,
    };
    await redis.set(cacheKey, JSON.stringify(result), "EX", 60 * 30);
    return result;
  }

  async searchMusic(query: string): Promise<YoutubeSearchResult[]> {
    if (!env.YOUTUBE_API_KEY) {
      throw new AppError(
        "Configure YOUTUBE_API_KEY no arquivo .env do backend para pesquisar músicas",
        503,
        "YOUTUBE_NOT_CONFIGURED",
      );
    }

    const cacheKey = `yt:search:${query.toLowerCase()}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as YoutubeSearchResult[];
    }

    await this.consumeQuota(SEARCH_COST + VIDEOS_COST);

    const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
    searchUrl.searchParams.set("part", "snippet");
    searchUrl.searchParams.set("type", "video");
    searchUrl.searchParams.set("videoCategoryId", "10");
    searchUrl.searchParams.set("videoEmbeddable", "true");
    searchUrl.searchParams.set("q", query);
    searchUrl.searchParams.set("maxResults", String(env.YOUTUBE_MAX_RESULTS));
    searchUrl.searchParams.set("key", env.YOUTUBE_API_KEY);

    const searchJson = await this.getJson<YoutubeSearchResponse>(searchUrl);
    this.assertYoutubeOk(searchJson);

    const ids = (searchJson.items ?? [])
      .map((item) => item.id?.videoId)
      .filter((id): id is string => Boolean(id));

    if (ids.length === 0) {
      await redis.set(cacheKey, JSON.stringify([]), "EX", env.YOUTUBE_SEARCH_CACHE_TTL_SECONDS);
      return [];
    }

    const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
    videosUrl.searchParams.set("part", "contentDetails,status");
    videosUrl.searchParams.set("id", ids.join(","));
    videosUrl.searchParams.set("key", env.YOUTUBE_API_KEY);

    const videosJson = await this.getJson<YoutubeVideosResponse>(videosUrl);
    this.assertYoutubeOk(videosJson);

    const details = new Map(
      (videosJson.items ?? []).map((item) => [
        item.id ?? "",
        {
          durationSeconds: parseIsoDuration(item.contentDetails?.duration ?? "PT0S"),
          embeddable: item.status?.embeddable !== false,
        },
      ]),
    );

    const results: YoutubeSearchResult[] = [];
    for (const item of searchJson.items ?? []) {
      const youtubeVideoId = item.id?.videoId;
      if (!youtubeVideoId) continue;
      const meta = details.get(youtubeVideoId);
      if (!meta?.embeddable) continue;
      results.push({
        youtubeVideoId,
        title: item.snippet?.title ?? "Sem título",
        channelTitle: item.snippet?.channelTitle ?? "Canal desconhecido",
        thumbnailUrl:
          item.snippet?.thumbnails?.medium?.url ??
          item.snippet?.thumbnails?.default?.url ??
          `https://i.ytimg.com/vi/${youtubeVideoId}/hqdefault.jpg`,
        durationSeconds: meta.durationSeconds,
      });
    }

    await redis.set(
      cacheKey,
      JSON.stringify(results),
      "EX",
      env.YOUTUBE_SEARCH_CACHE_TTL_SECONDS,
    );
    return results;
  }

  async getVideo(youtubeVideoId: string): Promise<YoutubeSearchResult | null> {
    if (!env.YOUTUBE_API_KEY) {
      throw new AppError(
        "Configure YOUTUBE_API_KEY no arquivo .env do backend para pesquisar músicas",
        503,
        "YOUTUBE_NOT_CONFIGURED",
      );
    }

    const cacheKey = `yt:video:${youtubeVideoId}`;
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached) as YoutubeSearchResult;

    await this.consumeQuota(VIDEOS_COST);

    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "snippet,contentDetails,status");
    url.searchParams.set("id", youtubeVideoId);
    url.searchParams.set("key", env.YOUTUBE_API_KEY);

    const json = await this.getJson<{
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          channelTitle?: string;
          categoryId?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
        };
        contentDetails?: { duration?: string };
        status?: { embeddable?: boolean };
      }>;
      error?: { errors?: Array<{ reason?: string }>; message?: string };
    }>(url);
    this.assertYoutubeOk(json);

    const item = json.items?.[0];
    if (!item?.id || item.status?.embeddable === false) return null;

    const result: YoutubeSearchResult = {
      youtubeVideoId: item.id,
      title: item.snippet?.title ?? "Sem título",
      channelTitle: item.snippet?.channelTitle ?? "Canal desconhecido",
      thumbnailUrl:
        item.snippet?.thumbnails?.medium?.url ??
        item.snippet?.thumbnails?.default?.url ??
        `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
      durationSeconds: parseIsoDuration(item.contentDetails?.duration ?? "PT0S"),
    };

    await redis.set(cacheKey, JSON.stringify(result), "EX", env.YOUTUBE_SEARCH_CACHE_TTL_SECONDS);
    return result;
  }

  private async consumeQuota(units: number): Promise<void> {
    const day = new Date().toISOString().slice(0, 10);
    const key = `yt:quota:${day}`;
    const used = await redis.incrby(key, units);
    if (used === units) {
      await redis.expire(key, 60 * 60 * 36);
    }
    if (used > env.YOUTUBE_DAILY_QUOTA_LIMIT) {
      await redis.decrby(key, units);
      throw new QuotaExceededError();
    }
  }

  private async getJson<T>(url: URL): Promise<T> {
    const response = await fetch(url);
    const json = (await response.json()) as T;
    if (!response.ok) {
      logger.warn({ status: response.status }, "youtube_http_error");
    }
    return json;
  }

  private assertYoutubeOk(payload: { error?: { errors?: Array<{ reason?: string }>; message?: string } }): void {
    if (!payload.error) return;
    const reason = payload.error.errors?.[0]?.reason;
    if (reason === "quotaExceeded" || reason === "dailyLimitExceeded") {
      throw new QuotaExceededError();
    }
    throw new ValidationError(payload.error.message ?? "Falha na API do YouTube");
  }
}
