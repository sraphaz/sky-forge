# Contexto: raiz do repositório.  docker build -f apps/platform/Dockerfile .
FROM node:22-slim AS build
WORKDIR /app
COPY packages/engine packages/engine
COPY packages/ui packages/ui
COPY apps/platform apps/platform
RUN cd packages/engine && npm ci && cd ../../apps/platform && npm ci && npm run build && npm prune --omit=dev

FROM node:22-slim
ENV NODE_ENV=production SKY_ROOT=/app HOST=0.0.0.0 PORT=4330 SKY_DB_PATH=/data/skyforge.db
WORKDIR /app/apps/platform
COPY --from=build /app/packages/engine /app/packages/engine
COPY --from=build /app/apps/platform/dist dist
COPY --from=build /app/apps/platform/node_modules node_modules
COPY apps/platform/package.json package.json
COPY apps/platform/migrations migrations
COPY apps/platform/scripts/backup.mjs scripts/backup.mjs
COPY methodology /app/methodology
COPY commercial /app/commercial
COPY sky.config.yaml /app/sky.config.yaml
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 4330
CMD ["node", "dist/server/entry.mjs"]
