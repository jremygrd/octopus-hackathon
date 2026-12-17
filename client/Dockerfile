# Static Three.js client served by nginx, which also proxies the public SpacetimeDB endpoints.
# Build context = repo root (the client reads ../content/*.json).
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS build
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY content /app/content
COPY client/ ./
RUN npm run build

FROM nginx:1.29-alpine
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/client/dist /usr/share/nginx/html
