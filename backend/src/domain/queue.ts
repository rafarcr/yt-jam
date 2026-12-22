export type SortableQueueItem = {
  id: string;
  position: number;
  voteCount: number;
  createdAt: Date;
};

export function sortQueue<T extends SortableQueueItem>(
  items: T[],
  mode: "FIFO" | "VOTES",
): T[] {
  const copy = [...items];
  if (mode === "VOTES") {
    copy.sort((a, b) => {
      if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
  } else {
    copy.sort((a, b) => {
      if (a.position !== b.position) return a.position - b.position;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
  }
  return copy;
}

export function nextPosition(items: { position: number }[]): number {
  if (items.length === 0) return 1;
  return Math.max(...items.map((item) => item.position)) + 1;
}

export function parseIsoDuration(duration: string): number {
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return hours * 3600 + minutes * 60 + seconds;
}

export function normalizeSearchQuery(query: string): string {
  return query.trim().replace(/\s+/g, " ").slice(0, 120);
}
