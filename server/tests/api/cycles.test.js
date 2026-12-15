const request = require('supertest');
const { testContext, signedInAgent } = require('../helpers/app');
const { businessFor } = require('../helpers/business');

let ctx;
let agent;
beforeAll(async () => {
  ctx = await testContext();
  ({ agent } = await signedInAgent(ctx, { role: 'tester' }));
  const a = { provider: 'Purple', product: 'OneVP', os: null, browser: null };
  const b = { provider: 'Tive', product: null, os: 'iOS', browser: null };
  const c = { provider: 'ZVRS', product: 'OneVP', os: null, browser: null };
  const result = (disposition, calls) => ({ tester: 'TE', testDate: '2026-10-15', finalDisposition: disposition, callResults: calls, notes: null });
  await businessFor(ctx.pool).imports.vrsCycle({
    cycleName: 'SeptDec2026',
    scenarios: [
      { kind: 'P2P', caller: a, callee: b, result: result('P', 'P') },
      { kind: 'P2P', caller: b, callee: a, result: result('F', 'FF') },
      { kind: 'P2P', caller: a, callee: c, result: null },
      { kind: 'VM', caller: a, callee: b, result: null },
    ],
  });
  // A retest that passed: the latest result is what counts.
  await businessFor(ctx.pool).imports.vrsCycle({
    cycleName: 'SeptDec2026',
    scenarios: [{ kind: 'P2P', caller: b, callee: a, result: { ...result('P', 'FP'), testDate: '2026-10-20' } }],
  });
  await ctx.pool.query("UPDATE vrs_scenarios SET in_scope = false WHERE kind = 'VM'");
  await businessFor(ctx.pool).imports.ipctsCalls({
    cycleName: 'Dec 2026',
    calls: [
      { testCallNumber: 1, owners: ['Tony'], reviewer: null, calledAt: null, clipName: 'x', service: { key: 's' }, caId: null, callStatus: 'good', issue: null, switchToCa: null, notes: null },
      { testCallNumber: 2, owners: ['Tony'], reviewer: null, calledAt: null, clipName: 'x', service: { key: 's' }, caId: null, callStatus: 'bad', issue: 'x', switchToCa: null, notes: null },
      { testCallNumber: 3, owners: ['Tony'], reviewer: null, calledAt: null, clipName: 'x', service: { key: 's' }, caId: null, callStatus: null, issue: null, switchToCa: null, notes: null },
    ],
  });
});
afterAll(async () => { await ctx.close(); });

test('GET /api/cycles lists cycles with their progress', async () => {
  const res = await agent.get('/api/cycles');
  expect(res.status).toBe(200);
  expect(res.body).toEqual([
    expect.objectContaining({ name: 'Dec 2026', program: 'IPCTS', status: 'active',
      progress: { total: 3, done: 2, passed: 1, failed: 1, remaining: 1 } }),
    expect.objectContaining({ name: 'SeptDec2026', program: 'VRS', status: 'active',
      progress: { total: 3, done: 2, passed: 2, failed: 0, remaining: 1 } }),
  ]);
});

test('GET /api/cycles/:id returns one cycle, and 404 for an unknown id', async () => {
  const list = await agent.get('/api/cycles');
  const vrs = list.body.find((c) => c.program === 'VRS');
  const res = await agent.get(`/api/cycles/${vrs.id}`);
  expect(res.status).toBe(200);
  expect(res.body.name).toBe('SeptDec2026');

  expect((await agent.get('/api/cycles/99999')).status).toBe(404);
  expect((await agent.get('/api/cycles/abc')).status).toBe(400);
});

test('cycles need a session', async () => {
  expect((await request(ctx.app).get('/api/cycles')).status).toBe(401);
});
