const request = require('supertest');
const { testContext, signedInAgent } = require('../helpers/app');

let ctx;
let admin;
let tester;
beforeAll(async () => {
  ctx = await testContext();
  admin = await signedInAgent(ctx, { name: 'Enzo', initials: 'IR', role: 'admin' });
  tester = await signedInAgent(ctx, { name: 'Tony', initials: 'TE', role: 'tester' });
});
afterAll(async () => { await ctx.close(); });

test('people endpoints need a session', async () => {
  expect((await request(ctx.app).get('/api/users')).status).toBe(401);
});

test('an admin can add a person, and the audit log records who did it', async () => {
  const res = await admin.agent.post('/api/users').send({ name: 'Carly Ross', initials: 'cr', email: 'carly@example.edu' });
  expect(res.status).toBe(201);
  expect(res.body).toMatchObject({ name: 'Carly Ross', initials: 'CR', role: 'tester', active: true });

  const { rows } = await ctx.pool.query(
    "SELECT actor_id FROM audit_log WHERE table_name = 'users' AND record_id = $1 AND action = 'INSERT'", [res.body.id]);
  expect(rows).toEqual([{ actor_id: admin.user.id }]);
});

test('names and initials must be unique and valid', async () => {
  expect((await admin.agent.post('/api/users').send({ name: 'Someone', initials: 'TE' })).status).toBe(409);
  expect((await admin.agent.post('/api/users').send({ name: '', initials: 'XX' })).status).toBe(400);
  expect((await admin.agent.post('/api/users').send({ name: 'X', initials: 'TOOLONG' })).status).toBe(400);
  expect((await admin.agent.post('/api/users').send({ name: 'X', role: 'boss' })).status).toBe(400);
});

test('testers can list people but not change them', async () => {
  const list = await tester.agent.get('/api/users');
  expect(list.status).toBe(200);
  expect(list.body.map((u) => u.initials)).toEqual(expect.arrayContaining(['IR', 'TE', 'CR']));
  expect((await tester.agent.post('/api/users').send({ name: 'Nope' })).status).toBe(403);
});

test('an admin can rename and deactivate a person', async () => {
  const { body: created } = await admin.agent.post('/api/users').send({ name: 'Temp', initials: 'TM' });
  const res = await admin.agent.patch(`/api/users/${created.id}`).send({ name: 'Temp Person', active: false });
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ name: 'Temp Person', active: false });
  expect((await admin.agent.patch('/api/users/99999').send({ name: 'x' })).status).toBe(404);
  expect((await admin.agent.patch(`/api/users/${created.id}`).send({ id: 5 })).status).toBe(400);
});

test('an admin cannot deactivate or demote themselves', async () => {
  expect((await admin.agent.patch(`/api/users/${admin.user.id}`).send({ active: false })).status).toBe(400);
  expect((await admin.agent.patch(`/api/users/${admin.user.id}`).send({ role: 'tester' })).status).toBe(400);
});
