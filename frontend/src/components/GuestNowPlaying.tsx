import type { PlaybackState, QueueItem } from "../types";
import { formatDuration } from "../lib/format";

export function GuestNowPlaying({
  nowPlaying,
  playback,
}: {
  nowPlaying: QueueItem | null;
  playback: PlaybackState | null;
}) {
  const duration = playback?.durationSeconds || nowPlaying?.durationSeconds || 0;
  const position = playback?.positionSeconds || 0;
  const progress = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;

  return (
    <div className="overflow-hidden rounded-3xl border border-white/10 bg-ink-800">
      {nowPlaying ? (
        <img src={nowPlaying.thumbnailUrl} alt="" className="h-44 w-full object-cover sm:h-56" />
      ) : (
        <div className="flex h-44 items-center justify-center text-white/40">Nenhuma música no momento</div>
      )}
      <div className="space-y-3 p-5">
        <p className="text-xs uppercase tracking-[0.2em] text-copper-300">
          {playback?.status === "paused" ? "Pausado no anfitrião" : "Tocando no ambiente"}
        </p>
        <h2 className="font-display text-2xl">{nowPlaying?.title ?? "Aguardando a próxima faixa"}</h2>
        <p className="text-sm text-white/50">{nowPlaying?.channelTitle}</p>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-copper-400 transition-all" style={{ width: `${progress}%` }} />
        </div>
        <div className="flex justify-between text-xs text-white/40">
          <span>{formatDuration(position)}</span>
          <span>{formatDuration(duration)}</span>
        </div>
      </div>
    </div>
  );
}
