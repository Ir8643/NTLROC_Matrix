const request = require('supertest');
const { testContext } = require('../helpers/app');

let ctx;
let tony;
beforeAll(async () => {
  ctx = await testContext();
  ({ rows: [tony] } = await ctx.pool.query("INSERT INTO users (name, initials) VALUES ('Tony', 'TE') RETURNING id"));
  await ctx.pool.query("INSERT INTO users (name, initials, active) VALUES ('Former', 'FO', false)");
});
afterAll(async () => { await ctx.close(); });

test('signing in sets a session that later requests use', async () => {
  const agent = request.agent(ctx.app);
  expect((await agent.get('/api/session')).status).toBe(401);

  const res = await agent.post('/api/session').send({ userId: tony.id });
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ id: tony.id, name: 'Tony', initials: 'TE', role: 'tester' });
  expect(res.headers['set-cookie'][0]).toMatch(/sid=.+; .*HttpOnly/);

  expect((await agent.get('/api/session')).body.name).toBe('Tony');
  const sid = res.headers['set-cookie'][0].match(/sid=([^;]+)/)[1];
  expect(await ctx.redis.get(`session:${sid}`)).toBe(String(tony.id));
});

test('signing out ends the session', async () => {
  const agent = request.agent(ctx.app);
  await agent.post('/api/session').send({ userId: tony.id });
  expect((await agent.delete('/api/session')).status).toBe(204);
  expect((await agent.get('/api/session')).status).toBe(401);
});

test('inactive or unknown people cannot sign in', async () => {
  const { rows: [former] } = await ctx.pool.query("SELECT id FROM users WHERE initials = 'FO'");
  expect((await request(ctx.app).post('/api/session').send({ userId: former.id })).status).toBe(403);
  expect((await request(ctx.app).post('/api/session').send({ userId: 9999 })).status).toBe(403);
  expect((await request(ctx.app).post('/api/session').send({})).status).toBe(400);
});

test('the sign-in list shows active people without needing a session', async () => {
  const res = await request(ctx.app).get('/api/session/people');
  expect(res.status).toBe(200);
  expect(res.body).toEqual([{ id: tony.id, name: 'Tony', initials: 'TE' }]);
});
