const { createClient } = require('redis');
const { freshDatabase } = require('./db');
const { createApp } = require('../../src/app');

const TEST_REDIS = process.env.TEST_REDIS_URL || 'redis://localhost:6379/15';

// Builds the Express app against a fresh test database and a flushed Redis database.
async function testContext() {
  const pool = await freshDatabase();
  const redis = createClient({ url: TEST_REDIS });
  await redis.connect();
  await redis.flushDb();
  const app = createApp({ pool, redis });
  return {
    app,
    pool,
    redis,
    async close() {
      await redis.quit();
      await pool.end();
    },
  };
}

module.exports = { testContext };
