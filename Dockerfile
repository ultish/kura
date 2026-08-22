# One container: API + built web static (SERVE_WEB=1).
FROM node:22-bookworm-slim AS base
RUN corepack enable && corepack prepare pnpm@9.5.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile || pnpm install

FROM deps AS build
COPY . .
RUN pnpm --filter @kura/core build \
 && pnpm --filter @kura/api build \
 && pnpm --filter @kura/web build

FROM base AS runtime
ENV NODE_ENV=production
ENV KURA_DB_PATH=/data/kura.db
ENV PORT=8787
ENV SERVE_WEB=1
COPY --from=build /app /app
RUN mkdir -p /data \
 && test -f /app/apps/web/dist/index.html
VOLUME ["/data"]
EXPOSE 8787
WORKDIR /app/apps/api
CMD ["node", "--import", "tsx", "src/index.ts"]
