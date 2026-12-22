# Jam Presencial

Plataforma de reprodução musical colaborativa para encontros presenciais. O anfitrião cria uma sessão, compartilha o QR Code e reproduz as músicas no dispositivo ligado ao som do ambiente. Os convidados entram sem conta, pesquisam no YouTube, adicionam faixas e votam na fila.

A integração usa exclusivamente as APIs oficiais do YouTube: Data API v3 no backend e IFrame Player API no dispositivo do anfitrião. O player permanece visível. Não há extração de áudio, ocultação de anúncios nem alteração do conteúdo audiovisual.

## Arquitetura

```
Navegador (React)  --REST/Socket.IO-->  API Node.js
                                         |-- PostgreSQL (sessões, fila, votos, histórico)
                                         |-- Redis (estado de reprodução, cache e cota)
                                         `-- YouTube Data API v3
```

O backend é a fonte de verdade. O frontend do anfitrião é o único que instancia o player. Os demais clientes acompanham `player:state`.

Camadas do backend:

- `domain`: permissões, ordenação da fila, sanitização e erros
- `application`: casos de uso de sessão, fila e reprodução
- `infrastructure`: Prisma, Redis, tokens e cliente YouTube
- `presentation`: HTTP, Swagger e Socket.IO

## Pastas

```
backend/src/{domain,application,infrastructure,presentation,config}
backend/prisma
backend/tests
frontend/src/{pages,components,hooks,lib}
```

## Modelo de dados

- `Session`: nome, código, visibilidade, senha e status
- `SessionSettings`: modo da fila, limites e permissões
- `Participant`: anfitrião ou convidado, token e presença
- `Track`: metadados do vídeo no YouTube
- `QueueItem`: item da fila com votos, posição e status
- `Vote`: um voto por participante e música
- `PlaybackHistory`: faixas já iniciadas

Todos os identificadores são UUID, com `createdAt` e `updatedAt`.

## Pré-requisitos

- Node.js 20+
- Docker e Docker Compose, ou PostgreSQL 16 e Redis 7 locais
- Chave da YouTube Data API v3

## Configuração

```bash
cp .env.example .env
```

Preencha `YOUTUBE_API_KEY` e `SESSION_TOKEN_PEPPER`.

## Execução com Docker

No Windows:

```bat
iniciar.bat
parar.bat
```

`iniciar.bat` builda backend e frontend, sobe Postgres, Redis, API e app, e abre `http://localhost:5173`.
`publicar.bat` sobe o stack em modo público e abre um túnel HTTPS compartilhável.
`parar.bat` encerra containers, o túnel e processos do projeto e libera as portas `4000`, `5173`, `5432` e `6379`.

```bash
docker compose up --build
```

- App: http://localhost:5173
- API: http://localhost:4000/api/health
- Swagger: http://localhost:4000/api/docs

## Execução local

Suba Postgres e Redis (`docker compose up -d postgres redis`) e, em dois terminais:

```bash
cd backend
npm install
npx prisma migrate deploy
npm run dev
```

```bash
cd frontend
npm install
npm run dev
```

O Prisma CLI lê `DATABASE_URL` em `backend/.env`. O servidor também carrega o `.env` da raiz.

## Testes

```bash
cd backend
npm test
```

## Fluxo principal

1. O anfitrião cria a sessão e abre o painel com o player oficial.
2. Convidados entram pelo QR Code, link ou código.
3. A pesquisa consulta `search.list` com `type=video`, `videoCategoryId=10` e `videoEmbeddable=true`, depois `videos.list` para a duração.
4. A fila, os votos e o estado do player sincronizam por Socket.IO.
5. Se a conexão cair, o cliente reconecta e recupera o snapshot da sessão.

## Eventos Socket.IO

`session:join`, `session:leave`, `session:close`, `participant:joined`, `participant:left`, `queue:add`, `queue:remove`, `queue:reorder`, `queue:updated`, `track:vote`, `player:play`, `player:pause`, `player:next`, `player:state`, `player:error`.

## Segurança

- Chave do YouTube apenas no backend
- Tokens opacos com hash SHA-256
- Validação Zod, rate limit, CORS e Helmet
- Permissões revalidadas em REST e Socket.IO
- Voto único por participante e item, com alternância
