export const swaggerDocument = {
  openapi: "3.0.3",
  info: {
    title: "Jam Presencial API",
    version: "1.0.0",
    description:
      "API REST da plataforma de reprodução musical colaborativa. Eventos em tempo real usam Socket.IO.",
  },
  servers: [{ url: "/api" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer" },
    },
  },
  paths: {
    "/health": {
      get: { summary: "Health check", responses: { "200": { description: "OK" } } },
    },
    "/sessions": {
      post: { summary: "Criar sessão", responses: { "201": { description: "Sessão criada" } } },
    },
    "/sessions/{code}": {
      get: { summary: "Pré-visualizar sessão", parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "OK" } } },
    },
    "/sessions/{code}/join": {
      post: { summary: "Entrar na sessão", parameters: [{ name: "code", in: "path", required: true, schema: { type: "string" } }], responses: { "201": { description: "Participante criado" } } },
    },
    "/session/state": {
      get: { summary: "Estado da sessão", security: [{ bearerAuth: [] }], responses: { "200": { description: "Snapshot" } } },
    },
    "/youtube/search": {
      get: {
        summary: "Pesquisar músicas no YouTube",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "q", in: "query", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Resultados" } },
      },
    },
    "/youtube/queue-playlist": {
      get: {
        summary: "Montar lista temporária da fila para o YouTube Music",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "ids", in: "query", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Lista temporária" } },
      },
    },
    "/queue": {
      post: { summary: "Adicionar música à fila", security: [{ bearerAuth: [] }], responses: { "201": { description: "Fila atualizada" } } },
    },
  },
};
