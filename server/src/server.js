const path = require('path');
const express = require('express');
const { createClient } = require('redis');
const { createPool } = require('./dal/db');
const { createApp } = require('./app');

// When CLIENT_DIST points at a built client (as in the Docker image), the API also serves
// the React app, so one container and one port is the whole site.
function withClient(api, dist) {
  const app = express();
  app.use(api);
  app.use(express.static(dist));
  app.get('/{*path}', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  return app;
}

async function main() {
  const pool = createPool();
  const redis = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
  redis.on('error', (err) => console.error('Redis error:', err.message));
  await redis.connect();

  const port = Number(process.env.PORT) || 4000;
  const api = createApp({ pool, redis });
  const app = process.env.CLIENT_DIST ? withClient(api, path.resolve(process.env.CLIENT_DIST)) : api;
  app.listen(port, () => console.log(`Listening on http://localhost:${port}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
