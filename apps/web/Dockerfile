FROM node:24.21.0-bookworm-slim@sha256:0e0ff40c39bc087845bfb27465a0df4ea419520094bc35842ff83dd8cbe6f9b6 AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@11.19.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN --mount=type=cache,id=optibiz-pnpm,target=/root/.local/share/pnpm/store,sharing=locked pnpm install --frozen-lockfile --fetch-timeout=180000 --network-concurrency=8
COPY packages packages
COPY apps/web apps/web
RUN pnpm --filter @optibiz/web build
FROM nginx/nginx-unprivileged:1.30.6-alpine@sha256:517607ae849a46afbd400616a783e4ead0290f52d20ccc0618ccea1a49362474
USER root
RUN apk upgrade --no-cache && apk add --no-cache 'pcre2>=10.49-r0' 'tiff=4.7.2-r0' 'libexpat=2.9.0-r0' 'libx11=1.8.14-r0' 'libxpm=3.5.20-r0'
COPY infrastructure/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
