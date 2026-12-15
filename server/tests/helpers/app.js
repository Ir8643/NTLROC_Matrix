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

// Creates a user directly in the database and returns a supertest agent signed in as them.
async function signedInAgent(ctx, { name = 'Admin', initials = 'AD', role = 'admin' } = {}) {
  const request = require('supertest');
  const { rows: [user] } = await ctx.pool.query(
    'INSERT INTO users (name, initials, role) VALUES ($1, $2, $3) RETURNING id', [name, initials, role]);
  const agent = request.agent(ctx.app);
  const res = await agent.post('/api/session').send({ userId: user.id });
  if (res.status !== 200) throw new Error(`sign-in failed: ${res.status} ${JSON.stringify(res.body)}`);
  const cookie = res.headers['set-cookie'][0].split(';')[0];
  return { agent, cookie, user: { id: user.id, name, initials, role } };
}

module.exports.signedInAgent = signedInAgent;
