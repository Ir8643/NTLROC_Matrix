const { testContext, signedInAgent } = require('../helpers/app');

let ctx;
let admin;
let tony;
let carly;
let cycle;
let scenarios;
beforeAll(async () => {
  ctx = await testContext();
  admin = await signedInAgent(ctx, { name: 'Enzo', initials: 'IR', role: 'admin' });
  tony = await signedInAgent(ctx, { name: 'Tony', initials: 'TE', role: 'tester' });
  carly = await signedInAgent(ctx, { name: 'Carly', initials: 'CR', role: 'tester' });
  const ids = [];
  for (const provider of ['Purple', 'Sorenson']) {
    ids.push((await admin.agent.post('/api/endpoints').send({ provider, product: 'Softphone', os: 'iOS' })).body.id);
  }
  cycle = (await admin.agent.post('/api/cycles').send({ name: 'C', program: 'VRS', kinds: ['P2P'], endpointIds: ids })).body;
  scenarios = (await admin.agent.get(`/api/cycles/${cycle.id}/scenarios`)).body;
});
afterAll(async () => { await ctx.close(); });

test('lists scenarios with caller, callee and no result yet', () => {
  expect(scenarios).toHaveLength(4);
  expect(scenarios[1]).toMatchObject({
    kind: 'P2P', inScope: true, assignee: null, latest: null, attempts: 0,
    caller: { label: 'Purple (Softphone / iOS / None)' }, callee: { label: 'Sorenson (Softphone / iOS / None)' },
  });
});

test('recording a result saves the P/F string and defaults the final call as the disposition', async () => {
  const res = await tony.agent.post(`/api/scenarios/${scenarios[1].id}/results`)
    .send({ callResults: 'fpp', notes: 'pixelation on first call', testDate: '2026-12-15' });
  expect(res.status).toBe(201);
  expect(res.body).toMatchObject({ callResults: 'FPP', passCalls: 2, failCalls: 1, finalDisposition: 'P', testDate: '2026-12-15' });

  const [row] = (await tony.agent.get(`/api/cycles/${cycle.id}/scenarios?status=passed`)).body;
  expect(row.latest).toMatchObject({ tester: 'Tony', testerInitials: 'TE', callResults: 'FPP', finalDisposition: 'P' });
  expect(row.attempts).toBe(1);
});

test('the disposition can differ from the last call, and history is kept', async () => {
  await carly.agent.post(`/api/scenarios/${scenarios[2].id}/results`).send({ callResults: 'P', testDate: '2026-12-14' });
  await carly.agent.post(`/api/scenarios/${scenarios[2].id}/results`).send({ callResults: 'PF', finalDisposition: 'F', testDate: '2026-12-15' });
  const history = (await carly.agent.get(`/api/scenarios/${scenarios[2].id}/results`)).body;
  expect(history.map((h) => [h.callResults, h.finalDisposition, h.tester])).toEqual([['PF', 'F', 'Carly'], ['P', 'P', 'Carly']]);
  const failed = (await carly.agent.get(`/api/cycles/${cycle.id}/scenarios?status=failed`)).body;
  expect(failed.map((s) => s.id)).toEqual([scenarios[2].id]);
});

test('bad results are rejected', async () => {
  const url = `/api/scenarios/${scenarios[0].id}/results`;
  expect((await tony.agent.post(url).send({ callResults: 'PX' })).status).toBe(400);
  expect((await tony.agent.post(url).send({ callResults: '' })).status).toBe(400);
  expect((await tony.agent.post(url).send({ callResults: 'P', finalDisposition: 'maybe' })).status).toBe(400);
  expect((await tony.agent.post(url).send({ callResults: 'P', testDate: '12/15/2026' })).status).toBe(400);
  expect((await tony.agent.post('/api/scenarios/99999/results').send({ callResults: 'P' })).status).toBe(404);
});

test('testers claim scenarios for themselves; admins assign anyone and set scope', async () => {
  const url = `/api/scenarios/${scenarios[3].id}`;
  expect((await tony.agent.patch(url).send({ assignedTo: tony.user.id })).status).toBe(200);
  expect((await tony.agent.patch(url).send({ assignedTo: carly.user.id })).status).toBe(400);
  expect((await tony.agent.patch(url).send({ inScope: false })).status).toBe(400);
  expect((await admin.agent.patch(url).send({ assignedTo: carly.user.id })).status).toBe(200);

  const mine = (await carly.agent.get(`/api/cycles/${cycle.id}/scenarios?assignee=${carly.user.id}`)).body;
  expect(mine.map((s) => s.assignee.name)).toEqual(['Carly']);

  expect((await admin.agent.patch(url).send({ inScope: false })).status).toBe(200);
  expect((await tony.agent.post(`${url}/results`).send({ callResults: 'P' })).status).toBe(400);
  const cycleNow = (await admin.agent.get(`/api/cycles/${cycle.id}`)).body;
  expect(cycleNow.progress).toEqual({ total: 3, done: 2, passed: 1, failed: 1, remaining: 1 });
});

test('results are in the audit log under the tester who entered them', async () => {
  const { rows } = await ctx.pool.query(
    "SELECT DISTINCT u.name FROM audit_log a JOIN users u ON u.id = a.actor_id WHERE a.table_name = 'vrs_results' ORDER BY 1");
  expect(rows.map((r) => r.name)).toEqual(['Carly', 'Tony']);
});
