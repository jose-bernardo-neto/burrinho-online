# syntax=docker/dockerfile:1

# Imagem única: o servidor Bun serve a API, o WebSocket e o build da SPA na porta 3000.

ARG BUN_VERSION=1.4.5

# ── Manifestos (cache das dependências) ──────────────────────────────────────
FROM oven/bun:${BUN_VERSION} AS manifestos
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

# ── Build da SPA ──────────────────────────────────────────────────────────────
FROM manifestos AS build
RUN bun install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN bun run build

# ── Dependências de produção + servidor ──────────────────────────────────────
FROM manifestos AS producao
RUN bun install --frozen-lockfile --production --filter '@burrinho/server'
COPY packages/shared packages/shared
COPY apps/server/src apps/server/src
COPY apps/server/drizzle apps/server/drizzle
COPY apps/server/seeds apps/server/seeds

# ── Imagem final ─────────────────────────────────────────────────────────────
FROM oven/bun:${BUN_VERSION}-slim
WORKDIR /app

COPY --from=producao --chown=bun:bun /app /app
COPY --from=build --chown=bun:bun /app/apps/web/dist /app/apps/web/dist
RUN mkdir -p /data && chown bun:bun /data

ENV NODE_ENV=production \
    PORT=3000 \
    DATABASE_PATH=/data/burrinho.db \
    STATIC_DIR=/app/apps/web/dist

USER bun
WORKDIR /app/apps/server
VOLUME /data
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["bun", "-e", "fetch('http://localhost:' + (process.env.PORT ?? 3000) + '/api/saude').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["bun", "src/index.ts"]
