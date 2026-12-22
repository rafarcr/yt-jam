import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, SkipBack, SkipForward } from "lucide-react";
import type { PlaybackState, QueueItem } from "../types";
import { formatDuration } from "../lib/format";
import { api } from "../lib/api";
import {
  detectYoutubeMusicPlatform,
  isMobileYoutubeMusicPlatform,
  markYoutubeMusicOpened,
  openInYoutubeMusic,
  wasYoutubeMusicOpened,
  youtubeMusicAppUrl,
  youtubeMusicHomeAppUrl,
  youtubeMusicUrl,
} from "../lib/youtubeMusic";

type Props = {
  token: string;
  nowPlaying: QueueItem | null;
  nextTrack: QueueItem | null;
  queue: QueueItem[];
  playback: PlaybackState | null;
  onPlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
};

const playButtonClass =
  "inline-flex items-center justify-center gap-2 rounded-2xl bg-copper-400 px-4 py-3 text-sm font-semibold text-ink-950 transition hover:bg-copper-300";

export function HostYoutubeMusic({
  token,
  nowPlaying,
  nextTrack,
  queue,
  playback,
  onPlay,
  onNext,
  onPrevious,
}: Props) {
  const platform = detectYoutubeMusicPlatform();
  const mobile = isMobileYoutubeMusicPlatform(platform);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [appOpened, setAppOpened] = useState(() => wasYoutubeMusicOpened());
  const [playlistId, setPlaylistId] = useState<string | null>(null);
  const [sentQueueKey, setSentQueueKey] = useState<string | null>(null);
  const startedRef = useRef(false);
  const preview = nowPlaying ?? nextTrack;
  const videoId = playback?.youtubeVideoId ?? preview?.youtubeVideoId ?? null;
  const queueIds = useMemo(() => {
    const ids = [nowPlaying?.youtubeVideoId, ...queue.map((item) => item.youtubeVideoId)].filter(
      (id): id is string => Boolean(id),
    );
    return [...new Set(ids)].slice(0, 50);
  }, [nowPlaying?.youtubeVideoId, queue]);
  const queueKey = queueIds.join(",");
  const launchUrl = videoId ? youtubeMusicAppUrl(videoId, platform, playlistId) : undefined;
  const webUrl = videoId ? youtubeMusicUrl(videoId, playlistId) : undefined;
  const homeAppUrl = youtubeMusicHomeAppUrl(platform);
  const homeWebUrl = youtubeMusicUrl();
  const queueChanged = Boolean(sentQueueKey && queueKey && sentQueueKey !== queueKey);

  useEffect(() => {
    if (!token || queueIds.length === 0) {
      setPlaylistId(null);
      return;
    }
    let cancelled = false;
    api
      .queuePlaylist(token, queueIds)
      .then((result) => {
        if (!cancelled) setPlaylistId(result.playlistId);
      })
      .catch(() => {
        if (!cancelled) setPlaylistId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, queueKey]);

  function markStarted() {
    startedRef.current = true;
    setSentQueueKey(queueKey);
    setPopupBlocked(false);
  }

  function markAppOpened() {
    markYoutubeMusicOpened();
    setAppOpened(true);
  }

  function launchDesktop() {
    if (!videoId) return;
    const opened = openInYoutubeMusic(videoId, playlistId);
    setPopupBlocked(!opened);
    if (opened) markStarted();
  }

  return (
    <div className="space-y-4">
      {mobile && (
        <div className="space-y-3 rounded-2xl border border-copper-400/30 bg-copper-400/10 p-4">
          <p className="text-sm font-semibold text-copper-200">1. Abra o YouTube Music neste celular</p>
          <p className="text-sm text-white/60">
            Abra o aplicativo antes de tocar a fila. Depois volte para esta sala e envie a fila para o YouTube Music.
          </p>
          <a href={homeAppUrl} className={`${playButtonClass} w-full`} onClick={markAppOpened}>
            <ExternalLink size={18} /> Abrir o YouTube Music
          </a>
          <a
            href={homeWebUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex text-sm text-copper-300 underline-offset-4 hover:underline"
            onClick={markAppOpened}
          >
            Se o app não abrir, toque aqui
          </a>
          {appOpened && (
            <p className="text-sm text-white/70">Aplicativo acionado. Volte para esta sala e toque a fila abaixo.</p>
          )}
        </div>
      )}
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-ink-900">
        {preview ? (
          <img src={preview.thumbnailUrl} alt="" className="h-52 w-full object-cover sm:h-64" />
        ) : (
          <div className="flex h-52 items-center justify-center text-white/40">Fila vazia</div>
        )}
      </div>
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-copper-300">
          {mobile ? "2. Toque a fila no YouTube Music" : "YouTube Music no anfitrião"}
        </p>
        <h2 className="mt-1 font-display text-2xl">{preview?.title ?? "Nenhuma música em reprodução"}</h2>
        <p className="text-sm text-white/50">
          {preview?.channelTitle ?? "Peça para os convidados adicionarem faixas ou busque uma música."}
        </p>
        {preview && <p className="mt-1 text-xs text-white/40">{formatDuration(preview.durationSeconds)}</p>}
        {queueIds.length > 1 && (
          <p className="mt-2 text-sm text-white/60">
            A fila com {queueIds.length} músicas vai para o YouTube Music e segue nessa ordem no aplicativo.
          </p>
        )}
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onPrevious}
          aria-label="Música anterior"
          className="inline-flex shrink-0 items-center justify-center rounded-2xl bg-white/5 px-3 py-3 text-white transition hover:bg-white/10 sm:px-4"
        >
          <SkipBack size={18} />
        </button>
        {videoId && launchUrl ? (
          mobile ? (
            <a
              href={launchUrl}
              className={`${playButtonClass} min-w-0 flex-1 px-3 text-center`}
              onClick={() => {
                onPlay();
                markStarted();
                markAppOpened();
              }}
            >
              <ExternalLink size={18} /> {queueIds.length > 1 ? "Tocar a fila no app" : "Tocar no app"}
            </a>
          ) : (
            <button
              type="button"
              className={`${playButtonClass} min-w-0 flex-1`}
              onClick={() => {
                onPlay();
                launchDesktop();
              }}
            >
              <ExternalLink size={18} /> {queueIds.length > 1 ? "Tocar a fila no YouTube Music" : "Tocar no YouTube Music"}
            </button>
          )
        ) : (
          <button type="button" className={`${playButtonClass} min-w-0 flex-1 cursor-not-allowed opacity-50`} disabled>
            <ExternalLink size={18} /> Tocar no YouTube Music
          </button>
        )}
        <button
          type="button"
          onClick={onNext}
          aria-label="Próxima música"
          className="inline-flex shrink-0 items-center justify-center rounded-2xl bg-white/5 px-3 py-3 text-white transition hover:bg-white/10 sm:px-4"
        >
          <SkipForward size={18} />
        </button>
      </div>
      {videoId && webUrl && (
        <div className="flex flex-col gap-2">
          {mobile && launchUrl && (
            <a href={launchUrl} className="inline-flex text-sm text-copper-300 underline-offset-4 hover:underline">
              Abrir esta fila no aplicativo
            </a>
          )}
          <a
            href={webUrl}
            target={mobile ? "_blank" : "yt-music-jam-host"}
            rel="noreferrer"
            className="inline-flex text-sm text-copper-300 underline-offset-4 hover:underline"
          >
            {mobile ? "Abrir esta fila no navegador" : "Abrir esta fila no YouTube Music"}
          </a>
        </div>
      )}
      {queueChanged && (
        <p className="text-sm text-copper-200">
          A fila mudou. Toque de novo em {mobile ? "Tocar a fila no app" : "Tocar a fila no YouTube Music"} para enviar a
          ordem atual ao aplicativo.
        </p>
      )}
      {popupBlocked && (
        <p className="text-sm text-red-200">
          O navegador bloqueou a janela. Use o link acima para abrir o YouTube Music.
        </p>
      )}
      <p className="text-xs text-white/40">
        {mobile
          ? "O YouTube Music toca a fila no aplicativo. Os convidados apenas adicionam músicas na fila."
          : "A reprodução acontece só no YouTube Music deste dispositivo. Os convidados apenas adicionam músicas na fila."}
      </p>
    </div>
  );
}
