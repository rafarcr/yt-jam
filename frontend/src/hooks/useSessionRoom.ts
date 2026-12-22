import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { api } from "../lib/api";
import { connectSocket } from "../lib/socket";
import { clearAuth, loadAuth } from "../lib/storage";
import type { PlaybackState, SessionSnapshot } from "../types";

export function useSessionRoom() {
  const auth = useMemo(() => loadAuth(), []);
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const [playback, setPlayback] = useState<PlaybackState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!auth?.token) {
      setError("Sessão não encontrada neste dispositivo");
      return;
    }

    let cancelled = false;
    api
      .state(auth.token)
      .then((state) => {
        if (!cancelled) {
          const snap = state as SessionSnapshot;
          setSnapshot(snap);
          setPlayback(snap.playback);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });

    const socket = connectSocket(auth.token);
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("session:join");
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("session:state", (state: SessionSnapshot) => {
      setSnapshot(state);
      setPlayback(state.playback);
    });
    socket.on("session:participants", (participants: SessionSnapshot["participants"]) => {
      setSnapshot((current) => (current ? { ...current, participants } : current));
    });
    socket.on("participant:joined", () => {
      socket.emit("session:join");
    });
    socket.on("participant:left", () => {
      socket.emit("session:join");
    });
    socket.on("player:state", (state: PlaybackState) => setPlayback(state));
    socket.on("player:pause", (state: PlaybackState) => setPlayback(state));
    socket.on("session:close", () => {
      clearAuth();
      setError("A sessão foi encerrada pelo anfitrião");
    });
    socket.on("session:error", (payload: { message?: string }) => {
      setError(payload.message ?? "Erro na sessão");
    });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, [auth?.token]);

  const emit = useCallback((event: string, payload?: unknown) => {
    socketRef.current?.emit(event, payload);
  }, []);

  return { auth, snapshot, playback, connected, error, emit, setError };
}
