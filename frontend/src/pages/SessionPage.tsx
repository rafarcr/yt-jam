import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, LogOut, Settings, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { GuestNowPlaying } from "../components/GuestNowPlaying";
import { HostYoutubeMusic } from "../components/HostYoutubeMusic";
import { QueueList } from "../components/QueueList";
import { SearchPanel } from "../components/SearchPanel";
import { useToast } from "../components/ToastProvider";
import { Button, Card, EmptyState, Shell, Skeleton } from "../components/ui";
import { useSessionRoom } from "../hooks/useSessionRoom";
import { clearAuth } from "../lib/storage";
import { formatTime } from "../lib/format";

type Tab = "fila" | "busca" | "pessoas" | "historico" | "ajustes";

export function SessionPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { auth, snapshot, playback, connected, error, emit } = useSessionRoom();
  const [tab, setTab] = useState<Tab>("fila");
  const tabReady = useRef(false);
  const isHost = snapshot?.me.role === "HOST";

  useEffect(() => {
    if (!snapshot || tabReady.current) return;
    tabReady.current = true;
    if (snapshot.me.role === "GUEST") setTab("busca");
  }, [snapshot]);

  const tabs = useMemo(() => {
    const base: Array<{ id: Tab; label: string }> = isHost
      ? [
          { id: "fila", label: "Fila" },
          { id: "busca", label: "Busca" },
          { id: "pessoas", label: "Pessoas" },
          { id: "historico", label: "Histórico" },
          { id: "ajustes", label: "Ajustes" },
        ]
      : [
          { id: "busca", label: "Adicionar" },
          { id: "fila", label: "Fila" },
          { id: "pessoas", label: "Pessoas" },
        ];
    return base;
  }, [isHost]);

  if (error && !snapshot) {
    return (
      <Shell>
        <Card>
          <p>{error}</p>
          <Button className="mt-4" onClick={() => navigate("/")}>
            Voltar ao início
          </Button>
        </Card>
      </Shell>
    );
  }

  if (!snapshot || !auth) {
    return (
      <Shell>
        <div className="space-y-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-64" />
          <Skeleton className="h-40" />
        </div>
      </Shell>
    );
  }

  const invite = `${window.location.origin}/join/${snapshot.session.code}`;

  return (
    <Shell>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-copper-300">
            {connected ? "Ao vivo" : "Reconectando"} · {snapshot.session.code}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl">{snapshot.session.name}</h1>
          <p className="text-sm text-white/50">
            {snapshot.me.displayName} · {isHost ? "Anfitrião" : "Participante"}
          </p>
        </div>
        <div className="flex gap-2">
          {!isHost && (
            <Button
              variant="ghost"
              onClick={() => {
                emit("session:leave");
                clearAuth();
                navigate("/");
              }}
            >
              <LogOut size={16} /> Sair
            </Button>
          )}
          {isHost && (
            <Button
              variant="danger"
              onClick={() => {
                emit("session:close");
                clearAuth();
                navigate("/");
              }}
            >
              Encerrar
            </Button>
          )}
        </div>
      </header>

      {error && <p className="mb-4 rounded-2xl bg-red-500/15 px-4 py-3 text-sm text-red-200">{error}</p>}

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-5">
          <Card>
            {isHost ? (
              <HostYoutubeMusic
                token={auth.token}
                nowPlaying={snapshot.nowPlaying}
                nextTrack={snapshot.queue[0] ?? null}
                queue={snapshot.queue}
                playback={playback}
                onPlay={() => emit("player:play")}
                onNext={() => emit("player:next")}
                onPrevious={() => emit("player:previous")}
              />
            ) : (
              <GuestNowPlaying nowPlaying={snapshot.nowPlaying} playback={playback} />
            )}
          </Card>

          {isHost && (
            <Card>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="rounded-2xl bg-white p-3">
                  <QRCodeSVG value={invite} size={132} />
                </div>
                <div className="space-y-2">
                  <p className="text-sm text-white/50">Convite da sala</p>
                  <p className="break-all text-sm">{invite}</p>
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      await navigator.clipboard.writeText(invite);
                      toast("Link copiado");
                    }}
                  >
                    <Copy size={16} /> Copiar link
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>

        <Card>
          <div className="mb-4 flex gap-2 overflow-x-auto">
            {tabs.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-full px-3 py-2 text-sm ${
                  tab === item.id ? "bg-copper-400 text-ink-950" : "bg-white/5 text-white/70"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === "fila" && (
            <QueueList
              items={snapshot.queue}
              role={snapshot.me.role}
              meId={snapshot.me.id}
              allowRemoveOwn={snapshot.settings.allowGuestRemoveOwn}
              onVote={(id) => emit("track:vote", { queueItemId: id })}
              onRemove={(id) => emit("queue:remove", { queueItemId: id })}
              onPlay={(id) => emit("queue:play", { queueItemId: id })}
              onMove={(id, direction) => {
                const ids = snapshot.queue.map((item) => item.id);
                const index = ids.indexOf(id);
                const target = index + direction;
                if (target < 0 || target >= ids.length) return;
                const next = [...ids];
                const [moved] = next.splice(index, 1);
                next.splice(target, 0, moved!);
                emit("queue:reorder", { orderedIds: next });
              }}
            />
          )}

          {tab === "busca" && (
            <SearchPanel
              token={auth.token}
              disabled={!isHost && !snapshot.settings.allowGuestSearch}
              onAdd={(youtubeVideoId) => {
                emit("queue:add", { youtubeVideoId });
                toast("Música enviada para a fila");
              }}
            />
          )}

          {tab === "pessoas" && (
            <div className="space-y-3">
              {snapshot.participants.map((person) => (
                <div key={person.id} className="flex items-center justify-between rounded-2xl bg-white/5 px-4 py-3">
                  <div>
                    <p className="font-medium">
                      {person.displayName} {person.role === "HOST" ? "· anfitrião" : ""}
                    </p>
                    <p className="text-xs text-white/40">
                      {person.isBlocked ? "bloqueado" : person.isConnected ? "conectado" : "ausente"}
                    </p>
                  </div>
                  {isHost && person.role !== "HOST" && (
                    <Button
                      variant="ghost"
                      onClick={() => emit("participant:block", { participantId: person.id, blocked: !person.isBlocked })}
                    >
                      {person.isBlocked ? "Desbloquear" : "Bloquear"}
                    </Button>
                  )}
                </div>
              ))}
              {snapshot.participants.length === 0 && (
                <EmptyState title="Ninguém na sala" description="Compartilhe o QR Code para começar." />
              )}
              <p className="flex items-center gap-2 text-xs text-white/40">
                <Users size={14} /> {snapshot.participants.filter((person) => person.isConnected).length} conectados
              </p>
            </div>
          )}

          {tab === "historico" && (
            <div className="space-y-3">
              {snapshot.history.length === 0 && (
                <EmptyState title="Sem histórico" description="As faixas tocadas aparecem aqui." />
              )}
              {snapshot.history.map((entry) => (
                <div key={entry.id} className="flex gap-3 rounded-2xl bg-white/5 p-3">
                  <img src={entry.thumbnailUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
                  <div>
                    <p className="text-sm font-medium">{entry.title}</p>
                    <p className="text-xs text-white/40">{formatTime(entry.startedAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "ajustes" && isHost && (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                emit("session:settings", {
                  name: String(form.get("name") ?? snapshot.session.name),
                  queueMode: String(form.get("queueMode")),
                  maxTracksPerParticipant: Number(form.get("maxTracks")),
                  allowGuestAdd: form.get("allowGuestAdd") === "on",
                  allowGuestVote: form.get("allowGuestVote") === "on",
                  allowGuestRemoveOwn: form.get("allowGuestRemoveOwn") === "on",
                  allowGuestSearch: form.get("allowGuestSearch") === "on",
                });
                toast("Configurações atualizadas");
              }}
            >
              <label className="block space-y-2 text-sm">
                Nome
                <input
                  name="name"
                  defaultValue={snapshot.session.name}
                  className="w-full rounded-2xl border border-white/10 bg-ink-900 px-4 py-3"
                />
              </label>
              <label className="block space-y-2 text-sm">
                Ordenação
                <select
                  name="queueMode"
                  defaultValue={snapshot.settings.queueMode}
                  className="w-full rounded-2xl border border-white/10 bg-ink-900 px-4 py-3"
                >
                  <option value="FIFO">Ordem de inclusão</option>
                  <option value="VOTES">Popularidade por votos</option>
                </select>
              </label>
              <label className="block space-y-2 text-sm">
                Limite por participante
                <input
                  name="maxTracks"
                  type="number"
                  min={1}
                  max={30}
                  defaultValue={snapshot.settings.maxTracksPerParticipant}
                  className="w-full rounded-2xl border border-white/10 bg-ink-900 px-4 py-3"
                />
              </label>
              {[
                ["allowGuestAdd", "Permitir adicionar músicas", snapshot.settings.allowGuestAdd],
                ["allowGuestVote", "Permitir votos", snapshot.settings.allowGuestVote],
                ["allowGuestRemoveOwn", "Permitir remover a própria música", snapshot.settings.allowGuestRemoveOwn],
                ["allowGuestSearch", "Permitir pesquisa", snapshot.settings.allowGuestSearch],
              ].map(([name, label, checked]) => (
                <label key={String(name)} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name={String(name)} defaultChecked={Boolean(checked)} />
                  {label}
                </label>
              ))}
              <Button type="submit" className="w-full">
                <Settings size={16} /> Salvar
              </Button>
            </form>
          )}
        </Card>
      </div>
    </Shell>
  );
}
