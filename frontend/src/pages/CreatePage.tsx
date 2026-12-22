import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { saveAuth } from "../lib/storage";
import { Button, Card, Field, Shell } from "../components/ui";
import { useToast } from "../components/ToastProvider";

export function CreatePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [isPublic, setIsPublic] = useState(true);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    try {
      const created = (await api.createSession({
        name: String(form.get("name") ?? ""),
        hostName: String(form.get("hostName") ?? ""),
        isPublic,
        password: isPublic ? undefined : String(form.get("password") ?? ""),
        queueMode: String(form.get("queueMode") ?? "FIFO"),
        maxTracksPerParticipant: Number(form.get("maxTracks") ?? 5),
      })) as { token: string; session: { code: string } };
      saveAuth({ token: created.token, code: created.session.code, role: "HOST" });
      toast("Sessão criada");
      navigate(`/s/${created.session.code}`);
    } catch (error) {
      toast(error instanceof ApiError ? error.message : "Não foi possível criar a sessão", "err");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Shell>
      <Link to="/" className="text-sm text-white/50">
        Voltar
      </Link>
      <h1 className="mt-4 font-display text-4xl">Nova sessão</h1>
      <Card className="mt-6 max-w-xl">
        <form className="space-y-4" onSubmit={onSubmit}>
          <Field label="Nome da sessão" name="name" required minLength={2} placeholder="Aniversário da Lia" />
          <Field label="Seu nome" name="hostName" required minLength={2} placeholder="Rafael" />
          <div className="flex gap-2">
            <Button type="button" variant={isPublic ? "primary" : "ghost"} onClick={() => setIsPublic(true)}>
              Pública
            </Button>
            <Button type="button" variant={!isPublic ? "primary" : "ghost"} onClick={() => setIsPublic(false)}>
              Com senha
            </Button>
          </div>
          {!isPublic && <Field label="Senha" name="password" type="password" minLength={4} required />}
          <label className="block space-y-2 text-sm text-white/70">
            <span>Ordenação da fila</span>
            <select name="queueMode" className="w-full rounded-2xl border border-white/10 bg-ink-900 px-4 py-3">
              <option value="FIFO">Ordem de inclusão</option>
              <option value="VOTES">Popularidade por votos</option>
            </select>
          </label>
          <Field label="Limite de músicas por participante" name="maxTracks" type="number" min={1} max={30} defaultValue={5} />
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Criando..." : "Abrir a sala"}
          </Button>
        </form>
      </Card>
    </Shell>
  );
}
