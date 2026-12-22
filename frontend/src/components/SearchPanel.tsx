import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { api } from "../lib/api";
import { formatDuration } from "../lib/format";
import type { SearchResult } from "../types";
import { Button, EmptyState, Skeleton } from "./ui";

export function SearchPanel({
  token,
  disabled,
  onAdd,
}: {
  token: string;
  disabled?: boolean;
  onAdd: (youtubeVideoId: string) => void;
}) {
  const [term, setTerm] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(term.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [term]);

  const query = useQuery({
    queryKey: ["youtube-search", debounced],
    queryFn: () => api.search(token, debounced),
    enabled: debounced.length >= 2 && !disabled,
  });

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-3 rounded-2xl border border-white/10 bg-ink-900 px-4 py-3">
        <Search size={18} className="text-white/40" />
        <input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Pesquisar música para adicionar à fila"
          disabled={disabled}
          className="w-full bg-transparent outline-none placeholder:text-white/30"
        />
      </label>
      {disabled && <p className="text-sm text-white/50">A pesquisa está desabilitada nesta sessão.</p>}
      {query.isFetching && (
        <div className="space-y-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      )}
      {query.isError && (
        <p className="text-sm text-red-300">
          {(query.error as Error).message.includes("YOUTUBE_API_KEY")
            ? "A pesquisa do YouTube ainda não está configurada. Inclua YOUTUBE_API_KEY no .env do backend e reinicie a API."
            : (query.error as Error).message}
        </p>
      )}
      {query.data?.results.length === 0 && debounced.length >= 2 && !query.isFetching && (
        <EmptyState title="Nenhum resultado" description="Tente outro termo ou artista." />
      )}
      <div className="space-y-3">
        {query.data?.results.map((item: SearchResult) => (
          <article key={item.youtubeVideoId} className="flex items-center gap-3 rounded-2xl bg-white/5 p-3">
            <img src={item.thumbnailUrl} alt="" className="h-14 w-20 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{item.title}</p>
              <p className="truncate text-xs text-white/50">
                {item.channelTitle} · {formatDuration(item.durationSeconds)}
              </p>
            </div>
            <Button className="px-3 py-2" onClick={() => onAdd(item.youtubeVideoId)}>
              <Plus size={16} />
            </Button>
          </article>
        ))}
      </div>
    </div>
  );
}
