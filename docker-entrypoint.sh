#!/bin/sh
# Bring the schema up to date, optionally load demo data, then start the app.
set -e
node server/scripts/migrate.js
if [ "$SEED_DEMO" = "true" ]; then
  node server/scripts/seed-demo.js
fi
exec "$@"
