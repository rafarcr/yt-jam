import type { PlaybackState, QueueItem } from "../types";
import { formatDuration } from "../lib/format";

export function GuestNowPlaying({
  nowPlaying,
}: {
  nowPlaying: QueueItem | null;
  playback: PlaybackState | null;
}) {
  return (
    <div className="overflow-hidden rounded-3xl border border-white/10 bg-ink-800">
      {nowPlaying ? (
        <img src={nowPlaying.thumbnailUrl} alt="" className="h-44 w-full object-cover sm:h-56" />
      ) : (
        <div className="flex h-44 items-center justify-center text-white/40">Nenhuma música no momento</div>
      )}
      <div className="space-y-3 p-5">
        <p className="text-xs uppercase tracking-[0.2em] text-copper-300">YouTube Music do anfitrião</p>
        <h2 className="font-display text-2xl">{nowPlaying?.title ?? "Aguardando a próxima faixa"}</h2>
        <p className="text-sm text-white/50">{nowPlaying?.channelTitle}</p>
        {nowPlaying && <p className="text-xs text-white/40">{formatDuration(nowPlaying.durationSeconds)}</p>}
        <p className="text-sm text-white/50">Você pode pesquisar e adicionar músicas na fila. A reprodução fica só no anfitrião.</p>
      </div>
    </div>
  );
}
