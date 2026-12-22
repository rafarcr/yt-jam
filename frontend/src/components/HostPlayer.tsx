import { useEffect, useRef } from "react";
import { Pause, Play, SkipBack, SkipForward, Volume2 } from "lucide-react";
import type { PlaybackState, QueueItem } from "../types";
import { formatDuration } from "../lib/format";
import { Button } from "./ui";

type Props = {
  nowPlaying: QueueItem | null;
  playback: PlaybackState | null;
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onState: (patch: Partial<PlaybackState>) => void;
  onError: (queueItemId: string, reason: string) => void;
};

function loadIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  return new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    if (!document.getElementById("youtube-iframe-api")) {
      const script = document.createElement("script");
      script.id = "youtube-iframe-api";
      script.src = "https://www.youtube.com/iframe_api";
      document.body.appendChild(script);
    }
  });
}

export function HostPlayer({
  nowPlaying,
  playback,
  onPlay,
  onPause,
  onNext,
  onPrevious,
  onState,
  onError,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YT.Player | null>(null);
  const readyRef = useRef(false);
  const lastVideo = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadIframeApi().then(() => {
      if (cancelled || !containerRef.current || playerRef.current) return;
      playerRef.current = new window.YT!.Player(containerRef.current, {
        width: "100%",
        height: "100%",
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            readyRef.current = true;
          },
          onStateChange: (event) => {
            if (event.data === window.YT!.PlayerState.ENDED) onNext();
          },
          onError: (event) => {
            if (nowPlaying) onError(nowPlaying.id, `youtube_error_${event.data}`);
          },
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const player = playerRef.current;
    const videoId = playback?.youtubeVideoId ?? nowPlaying?.youtubeVideoId ?? null;
    if (!player || !readyRef.current || !videoId) return;
    if (lastVideo.current !== videoId) {
      player.loadVideoById(videoId);
      lastVideo.current = videoId;
    }
    if (playback?.status === "playing") player.playVideo();
    if (playback?.status === "paused") player.pauseVideo();
    if (typeof playback?.volume === "number") player.setVolume(playback.volume);
  }, [nowPlaying?.youtubeVideoId, playback?.youtubeVideoId, playback?.status, playback?.volume]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || !readyRef.current) return;
      onState({
        positionSeconds: player.getCurrentTime() || 0,
        durationSeconds: player.getDuration() || playback?.durationSeconds || 0,
        status: playback?.status,
        volume: playback?.volume,
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [onState, playback?.durationSeconds, playback?.status, playback?.volume]);

  const duration = playback?.durationSeconds || nowPlaying?.durationSeconds || 0;
  const position = playback?.positionSeconds || 0;

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-black">
        <div className="aspect-video w-full">
          <div ref={containerRef} className="h-full w-full" />
        </div>
      </div>
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-copper-300">No som agora</p>
        <h2 className="mt-1 font-display text-2xl">{nowPlaying?.title ?? "Fila vazia"}</h2>
        <p className="text-sm text-white/50">{nowPlaying?.channelTitle ?? "Adicione uma música para começar"}</p>
      </div>
      <input
        type="range"
        min={0}
        max={Math.max(duration, 1)}
        value={Math.min(position, duration || 0)}
        onChange={(event) => {
          const next = Number(event.target.value);
          playerRef.current?.seekTo(next, true);
          onState({ positionSeconds: next });
        }}
        className="w-full accent-copper-400"
      />
      <div className="flex items-center justify-between text-xs text-white/50">
        <span>{formatDuration(position)}</span>
        <span>{formatDuration(duration)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" onClick={onPrevious} aria-label="Música anterior">
          <SkipBack size={18} />
        </Button>
        {playback?.status === "playing" ? (
          <Button onClick={onPause}>
            <Pause size={18} /> Pausar
          </Button>
        ) : (
          <Button onClick={onPlay}>
            <Play size={18} /> Tocar
          </Button>
        )}
        <Button variant="ghost" onClick={onNext} aria-label="Próxima música">
          <SkipForward size={18} />
        </Button>
        <label className="ml-auto flex items-center gap-2 text-white/60">
          <Volume2 size={16} />
          <input
            type="range"
            min={0}
            max={100}
            value={playback?.volume ?? 80}
            onChange={(event) => {
              const volume = Number(event.target.value);
              playerRef.current?.setVolume(volume);
              onState({ volume });
            }}
            className="accent-copper-400"
          />
        </label>
      </div>
      <p className="text-xs text-white/40">
        O player oficial do YouTube permanece visível. Anúncios e o conteúdo audiovisual seguem as políticas da plataforma.
      </p>
    </div>
  );
}
