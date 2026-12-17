# One-shot "publisher" image: builds the SpacetimeDB module and publishes it to the server.
# Build context = repo root (the module uses the shared terrain generator).
ARG SPACETIME_VERSION=v2.18.0
FROM clockworklabs/spacetime:${SPACETIME_VERSION} AS stdb

FROM node:22-bookworm-slim
# The CLI needs the standalone binary next to it to inspect the module schema (spacetime generate).
COPY --from=stdb /opt/spacetime /opt/spacetime
RUN ln -s /opt/spacetime/spacetimedb-cli /usr/local/bin/spacetime
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY design/package.json design/terrain.js /app/design/
COPY server/tsconfig.json ./
COPY server/src ./src
COPY server/publish.sh /usr/local/bin/publish
# CLI identity (owner of the database) lives in a volume so every publish uses the same one.
RUN mkdir -p /home/node/.config/spacetime && chown -R node:node /home/node/.config /app/server
USER node
RUN spacetime build --module-path . --lint-dir=
ENTRYPOINT ["publish"]
