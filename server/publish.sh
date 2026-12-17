#!/bin/sh
# Publishes the module to $SPACETIME_SERVER as database $SPACETIME_DB.
# Breaking schema changes wipe the game data (--delete-data=on-conflict): fine for a hackathon, never for real users.
set -eu
SERVER="${SPACETIME_SERVER:-http://spacetimedb:3000}"
DB="${SPACETIME_DB:-surge-frontier}"

i=0
until spacetime server ping "$SERVER" >/dev/null 2>&1; do
  i=$((i + 1))
  [ "$i" -ge 60 ] && { echo "SpacetimeDB at $SERVER is not reachable" >&2; exit 1; }
  sleep 1
done

exec spacetime publish --server "$SERVER" --module-path /app/server \
  --build-options='--lint-dir=' --delete-data=on-conflict --yes "$DB"
