import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { saveAuth } from "../lib/storage";
import { Button, Card, Field, Shell } from "../components/ui";
import { useToast } from "../components/ToastProvider";

type Preview = { name: string; requiresPassword: boolean; status: string };

export function JoinPage() {
  const { code: routeCode } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [code, setCode] = useState(routeCode ?? "");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!routeCode) return;
    api
      .previewSession(routeCode)
      .then((data) => setPreview(data as Preview))
      .catch((error: Error) => toast(error.message, "err"));
  }, [routeCode, toast]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const sessionCode = String(form.get("code") ?? code).toUpperCase();
    setLoading(true);
    try {
      const joined = (await api.joinSession(sessionCode, {
        displayName: String(form.get("displayName") ?? ""),
        password: String(form.get("password") ?? "") || undefined,
      })) as { token: string; session: { code: string } };
      saveAuth({ token: joined.token, code: joined.session.code, role: "GUEST" });
      navigate(`/s/${joined.session.code}`);
    } catch (error) {
      toast(error instanceof ApiError ? error.message : "Não foi possível entrar", "err");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Shell>
      <Link to="/" className="text-sm text-white/50">
        Voltar
      </Link>
      <h1 className="mt-4 font-display text-4xl">Entrar na jam</h1>
      <Card className="mt-6 max-w-xl">
        {preview && (
          <p className="mb-4 text-white/60">
            {preview.name} · {preview.status === "ACTIVE" ? "aberta" : "encerrada"}
          </p>
        )}
        <form className="space-y-4" onSubmit={onSubmit}>
          <Field
            label="Código da sessão"
            name="code"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            required
          />
          <Field label="Seu nome" name="displayName" required minLength={2} />
          {(preview?.requiresPassword || !preview) && (
            <Field label="Senha, se houver" name="password" type="password" />
          )}
          <Button type="submit" disabled={loading} className="w-full">
            {loading ? "Entrando..." : "Entrar"}
          </Button>
        </form>
      </Card>
    </Shell>
  );
}
