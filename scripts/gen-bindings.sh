#!/usr/bin/env bash
# Regenerates client/src/module_bindings from the server module. Needs only Docker.
# Run after any change to tables or reducers in server/src, and commit the result.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

docker build -q -f server/Dockerfile -t octopus/publisher:bindings . >/dev/null
rm -rf client/src/module_bindings
mkdir -p client/src/module_bindings
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/client/src/module_bindings:/out" \
  --entrypoint spacetime octopus/publisher:bindings \
  generate --lang typescript --out-dir /out --js-path /app/server/dist/bundle.js -y >/dev/null
echo "✔ client/src/module_bindings regenerated"
