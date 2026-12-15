const { createClient } = require('redis');
const { createPool } = require('./db/pool');
const { createApp } = require('./app');

async function main() {
  const pool = createPool();
  const redis = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
  redis.on('error', (err) => console.error('Redis error:', err.message));
  await redis.connect();

  const port = Number(process.env.PORT) || 4000;
  createApp({ pool, redis }).listen(port, () => console.log(`API listening on http://localhost:${port}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
