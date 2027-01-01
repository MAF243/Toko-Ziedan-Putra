FROM node:24.22.1-bookworm-slim@sha256:55fb5f5a527ea2c5c4a95f963e48ef90aa38c7b346054fdc8ee9957a2b55d205 AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@11.19.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN --mount=type=cache,id=optibiz-pnpm,target=/root/.local/share/pnpm/store,sharing=locked pnpm install --frozen-lockfile --fetch-timeout=180000 --network-concurrency=8
COPY packages packages
COPY apps/api apps/api
RUN pnpm db:generate && pnpm --filter @optibiz/api build
FROM build AS test
RUN mkdir -p /app/node_modules/.vite-temp /tmp/imports && chown -R node:node /app/apps/api /app/node_modules/.vite-temp /tmp/imports && chmod 0700 /tmp/imports
USER node
CMD ["pnpm","--filter","@optibiz/api","test:integration"]
FROM build AS production-dependencies
RUN pnpm --filter @optibiz/api deploy --prod --legacy /runtime
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:78f07ef1b5ea71ad7c055df15d0dd8997f2d288f9158623c4d4ae3d765b7d50d AS runtime
WORKDIR /app
COPY --from=production-dependencies /runtime/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./dist
USER 65532
ENV NODE_ENV=production
EXPOSE 3000
CMD ["dist/main.js"]
FROM build AS migrate
USER node
CMD ["pnpm","db:migrate"]
