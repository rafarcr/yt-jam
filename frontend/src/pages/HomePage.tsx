import { Link } from "react-router-dom";
import { QrCode, Radio, Users } from "lucide-react";
import { Button, Card, Shell } from "../components/ui";

export function HomePage() {
  return (
    <Shell>
      <div className="flex min-h-[80vh] flex-col justify-center gap-8">
        <div className="max-w-2xl">
          <p className="text-sm uppercase tracking-[0.28em] text-copper-300">Jam presencial</p>
          <h1 className="mt-3 font-display text-5xl leading-tight sm:text-6xl">A sala escolhe. O som fica no ambiente.</h1>
          <p className="mt-4 max-w-xl text-white/60">
            Crie uma sessão, compartilhe o QR Code e deixe os convidados adicionarem músicas na fila. A reprodução
            acontece só no YouTube Music do anfitrião.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <Radio className="text-copper-300" />
            <h2 className="mt-3 font-semibold">Anfitrião</h2>
            <p className="mt-1 text-sm text-white/50">Abre o YouTube Music e controla a fila da sala.</p>
          </Card>
          <Card>
            <Users className="text-copper-300" />
            <h2 className="mt-3 font-semibold">Convidados</h2>
            <p className="mt-1 text-sm text-white/50">Entram sem conta, pesquisam e adicionam músicas na fila.</p>
          </Card>
          <Card>
            <QrCode className="text-copper-300" />
            <h2 className="mt-3 font-semibold">Presença</h2>
            <p className="mt-1 text-sm text-white/50">Link, código curto ou QR Code para entrar na hora.</p>
          </Card>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link to="/create">
            <Button className="w-full sm:w-auto">Criar sessão</Button>
          </Link>
          <Link to="/join">
            <Button variant="ghost" className="w-full sm:w-auto">
              Entrar com código
            </Button>
          </Link>
        </div>
      </div>
    </Shell>
  );
}
