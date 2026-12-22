const WINDOW_NAME = "yt-music-jam-host";
const ANDROID_PACKAGE = "com.google.android.apps.youtube.music";
const APP_OPEN_KEY = "jam.ytmusic.opened";

export type YoutubeMusicPlatform = "android" | "ios" | "desktop";

function currentUserAgent(): string {
  return typeof navigator === "undefined" ? "" : navigator.userAgent;
}

function isIpadOs(): boolean {
  if (typeof navigator === "undefined") return false;
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}

export function detectYoutubeMusicPlatform(userAgent = currentUserAgent()): YoutubeMusicPlatform {
  if (/Android/i.test(userAgent)) return "android";
  if (/iPhone|iPad|iPod/i.test(userAgent) || isIpadOs()) return "ios";
  return "desktop";
}

export function isMobileYoutubeMusicPlatform(platform = detectYoutubeMusicPlatform()): boolean {
  return platform !== "desktop";
}

export function youtubeMusicUrl(videoId?: string, playlistId?: string | null): string {
  if (!videoId) return "https://music.youtube.com/";
  const params = new URLSearchParams({ v: videoId });
  if (playlistId) params.set("list", playlistId);
  return `https://music.youtube.com/watch?${params.toString()}`;
}

function youtubeMusicNativePath(videoId?: string, playlistId?: string | null): string {
  if (!videoId) return "music.youtube.com/";
  const params = new URLSearchParams({ v: videoId, feature: "applinks" });
  if (playlistId) params.set("list", playlistId);
  return `music.youtube.com/watch?${params.toString()}`;
}

export function youtubeMusicNativeUrl(videoId?: string): string {
  return `vnd.youtube.music://${youtubeMusicNativePath(videoId)}`;
}

function androidIntentUrl(path: string, fallbackUrl: string): string {
  const fallback = encodeURIComponent(fallbackUrl);
  return `intent://${path}#Intent;scheme=vnd.youtube.music;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=${ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`;
}

export function youtubeMusicAppUrl(
  videoId?: string,
  platform = detectYoutubeMusicPlatform(),
  playlistId?: string | null,
): string {
  const webUrl = youtubeMusicUrl(videoId, playlistId);
  const nativePath = youtubeMusicNativePath(videoId, playlistId);
  if (platform === "android") return androidIntentUrl(nativePath, webUrl);
  if (platform === "ios") return `vnd.youtube.music://${nativePath}`;
  return webUrl;
}

export function youtubeMusicHomeAppUrl(platform = detectYoutubeMusicPlatform()): string {
  return youtubeMusicAppUrl(undefined, platform);
}

export function markYoutubeMusicOpened(): void {
  sessionStorage.setItem(APP_OPEN_KEY, "1");
}

export function wasYoutubeMusicOpened(): boolean {
  return sessionStorage.getItem(APP_OPEN_KEY) === "1";
}

export function openInYoutubeMusic(videoId: string, playlistId?: string | null): boolean {
  const platform = detectYoutubeMusicPlatform();
  if (isMobileYoutubeMusicPlatform(platform)) {
    window.location.assign(youtubeMusicAppUrl(videoId, platform, playlistId));
    return true;
  }

  const opened = window.open(youtubeMusicUrl(videoId, playlistId), WINDOW_NAME);
  if (opened) {
    opened.focus();
    return true;
  }
  return false;
}
