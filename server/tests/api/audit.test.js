const request = require('supertest');
const { testContext, signedInAgent } = require('../helpers/app');

let ctx;
let admin;
let tony;
let person;
beforeAll(async () => {
  ctx = await testContext();
  admin = await signedInAgent(ctx, { name: 'Enzo', initials: 'IR', role: 'admin' });
  tony = await signedInAgent(ctx, { name: 'Tony', initials: 'TE', role: 'tester' });
  person = (await admin.agent.post('/api/users').send({ name: 'Cole', initials: 'CM' })).body;
  await admin.agent.patch(`/api/users/${person.id}`).send({ name: 'Cole M', role: 'admin' });
});
afterAll(async () => { await ctx.close(); });

test('lists changes newest first with who made them and what changed', async () => {
  const res = await tony.agent.get(`/api/audit?table=users&recordId=${person.id}`);
  expect(res.status).toBe(200);
  expect(res.body.entries).toEqual([
    expect.objectContaining({ table: 'users', recordId: person.id, action: 'UPDATE', actor: 'Enzo',
      changes: [{ field: 'name', from: 'Cole', to: 'Cole M' }, { field: 'role', from: 'tester', to: 'admin' }] }),
    expect.objectContaining({ action: 'INSERT', actor: 'Enzo', changes: [] }),
  ]);
});

test('filters by person and pages with "before"', async () => {
  const all = (await tony.agent.get(`/api/audit?actor=${admin.user.id}&limit=1`)).body;
  expect(all.entries).toHaveLength(1);
  expect(all.nextBefore).toEqual(expect.any(Number));
  const next = (await tony.agent.get(`/api/audit?actor=${admin.user.id}&limit=1&before=${all.nextBefore}`)).body;
  expect(next.entries[0].id).toBeLessThan(all.entries[0].id);
});

test('rejects unknown tables and needs a session', async () => {
  expect((await tony.agent.get('/api/audit?table=passwords')).status).toBe(400);
  expect((await request(ctx.app).get('/api/audit')).status).toBe(401);
});
