import { ArrowDown, ArrowUp, Play, ThumbsUp, Trash2 } from "lucide-react";
import type { QueueItem, Role } from "../types";
import { formatDuration, formatTime } from "../lib/format";
import { Button, EmptyState } from "./ui";

export function QueueList({
  items,
  role,
  meId,
  allowRemoveOwn,
  onVote,
  onRemove,
  onPlay,
  onMove,
}: {
  items: QueueItem[];
  role: Role;
  meId: string;
  allowRemoveOwn: boolean;
  onVote: (id: string) => void;
  onRemove: (id: string) => void;
  onPlay: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
}) {
  if (items.length === 0) {
    return <EmptyState title="Fila vazia" description="Pesquise uma música e adicione para a sala." />;
  }

  return (
    <div className="space-y-3">
      {items.map((item, index) => {
        const canRemove = role === "HOST" || (allowRemoveOwn && item.addedByParticipantId === meId);
        return (
          <article key={item.id} className="flex gap-3 rounded-2xl bg-white/5 p-3">
            <img src={item.thumbnailUrl} alt="" className="h-16 w-16 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{item.title}</p>
              <p className="truncate text-xs text-white/50">
                {item.addedByName} · {formatTime(item.createdAt)} · {formatDuration(item.durationSeconds)}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="ghost" className="px-3 py-2" onClick={() => onVote(item.id)}>
                  <ThumbsUp size={14} className={item.votedByMe ? "text-copper-300" : ""} />
                  {item.voteCount}
                </Button>
                {role === "HOST" && (
                  <>
                    <Button variant="ghost" className="px-3 py-2" onClick={() => onPlay(item.id)}>
                      <Play size={14} />
                    </Button>
                    <Button variant="ghost" className="px-3 py-2" onClick={() => onMove(item.id, -1)} disabled={index === 0}>
                      <ArrowUp size={14} />
                    </Button>
                    <Button
                      variant="ghost"
                      className="px-3 py-2"
                      onClick={() => onMove(item.id, 1)}
                      disabled={index === items.length - 1}
                    >
                      <ArrowDown size={14} />
                    </Button>
                  </>
                )}
                {canRemove && (
                  <Button variant="ghost" className="px-3 py-2" onClick={() => onRemove(item.id)}>
                    <Trash2 size={14} />
                  </Button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
