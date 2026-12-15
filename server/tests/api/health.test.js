const request = require('supertest');
const { testContext } = require('../helpers/app');

let ctx;
beforeAll(async () => { ctx = await testContext(); });
afterAll(async () => { await ctx.close(); });

test('GET /api/health reports the database and Redis as up', async () => {
  const res = await request(ctx.app).get('/api/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ status: 'ok', database: 'ok', redis: 'ok' });
});

test('unknown API routes return a JSON 404', async () => {
  const res = await request(ctx.app).get('/api/nope');
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ error: 'Not found' });
});
