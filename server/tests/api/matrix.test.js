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

async function addEndpoint(body) {
  const res = await admin.agent.post('/api/endpoints').send(body);
  expect(res.status).toBe(201);
  return res.body;
}

describe('endpoints', () => {
  test('admins add endpoints and the label is built for them', async () => {
    const ep = await addEndpoint({ provider: 'Purple', product: 'CloudVP', os: 'Windows', browser: 'Chrome' });
    expect(ep).toMatchObject({ provider: 'Purple', product: 'CloudVP', os: 'Windows', browser: 'Chrome', label: 'Purple (CloudVP / Windows / Chrome)', active: true });
    expect((await admin.agent.post('/api/endpoints').send({ provider: 'Purple', product: 'CloudVP', os: 'Windows', browser: 'Chrome' })).status).toBe(409);
    expect((await admin.agent.post('/api/endpoints').send({ product: 'x' })).status).toBe(400);
    expect((await tester.agent.post('/api/endpoints').send({ provider: 'X' })).status).toBe(403);
  });

  test('everyone signed in can list endpoints', async () => {
    const res = await tester.agent.get('/api/endpoints');
    expect(res.status).toBe(200);
    expect(res.body.map((e) => e.label)).toContain('Purple (CloudVP / Windows / Chrome)');
  });
});

describe('creating a new matrix', () => {
  let a; let b; let c; let first;

  beforeAll(async () => {
    a = await addEndpoint({ provider: 'Sorenson', product: 'VP2' });
    b = await addEndpoint({ provider: 'Tive', os: 'iOS' });
    c = await addEndpoint({ provider: 'ZVRS', product: 'OneVP' });
  });

  test('generates every caller/callee pair for each kind', async () => {
    const res = await admin.agent.post('/api/cycles').send({
      name: 'JanApr2027', program: 'VRS', kinds: ['P2P', 'VM'], endpointIds: [a.id, b.id, c.id],
      startDate: '2027-01-11', endDate: '2027-04-30',
    });
    expect(res.status).toBe(201);
    first = res.body;
    expect(first).toMatchObject({ name: 'JanApr2027', program: 'VRS', startDate: '2027-01-11', endDate: '2027-04-30',
      progress: { total: 18, done: 0, remaining: 18 } });
  });

  test('copies scope and app versions from an earlier cycle', async () => {
    const scenarios = await admin.agent.get(`/api/cycles/${first.id}/scenarios`);
    const selfCalls = scenarios.body.filter((s) => s.caller.id === s.callee.id);
    for (const s of selfCalls) {
      expect((await admin.agent.patch(`/api/scenarios/${s.id}`).send({ inScope: false })).status).toBe(200);
    }
    await tester.agent.post(`/api/cycles/${first.id}/versions`).send({ endpointId: a.id, version: '2.2.2.23' });

    const d = await addEndpoint({ provider: 'Convo', product: 'Convo Call', os: 'iOS' });
    const res = await admin.agent.post('/api/cycles').send({
      name: 'MayAug2027', program: 'VRS', kinds: ['P2P'], endpointIds: [a.id, b.id, c.id, d.id], copyScopeFrom: first.id,
    });
    expect(res.status).toBe(201);
    // 3x3 pairs minus 3 self-calls copied as out of scope, plus 7 new pairs that involve the new endpoint.
    expect(res.body.progress.total).toBe(6 + 7);

    const versions = await tester.agent.get(`/api/cycles/${res.body.id}/versions`);
    expect(versions.body.find((v) => v.endpoint.id === a.id)).toMatchObject({ version: '2.2.2.23' });
    expect(versions.body.find((v) => v.endpoint.id === d.id)).toMatchObject({ version: null });
  });

  test('pairs missing from the source cycle stay out of scope unless an endpoint is new', async () => {
    // Imported cycles only hold the in-scope pairs, so a pair between two known endpoints
    // that is absent from the source was out of scope there.
    await ctx.pool.query('DELETE FROM vrs_scenarios WHERE cycle_id = $1 AND caller_endpoint_id = $2 AND callee_endpoint_id = $3', [first.id, a.id, b.id]);
    const e = await addEndpoint({ provider: 'Purple', product: 'P70' });
    const res = await admin.agent.post('/api/cycles').send({
      name: 'Sparse', program: 'VRS', kinds: ['P2P'], endpointIds: [a.id, b.id, e.id], copyScopeFrom: first.id,
    });
    const scenarios = (await admin.agent.get(`/api/cycles/${res.body.id}/scenarios`)).body;
    const scope = (x, y) => scenarios.find((s) => s.caller.id === x.id && s.callee.id === y.id).inScope;
    expect(scope(a, b)).toBe(false); // missing from the source
    expect(scope(b, a)).toBe(true); // in scope in the source
    expect(scope(a, a)).toBe(false); // out of scope in the source
    expect(scope(a, e)).toBe(true); // new endpoint
  });

  test('rejects bad input and non-admins', async () => {
    expect((await tester.agent.post('/api/cycles').send({ name: 'X', program: 'VRS', kinds: ['P2P'], endpointIds: [a.id] })).status).toBe(403);
    expect((await admin.agent.post('/api/cycles').send({ name: 'JanApr2027', program: 'VRS', kinds: ['P2P'], endpointIds: [a.id] })).status).toBe(409);
    expect((await admin.agent.post('/api/cycles').send({ name: 'Y', program: 'VRS', kinds: [], endpointIds: [a.id] })).status).toBe(400);
    expect((await admin.agent.post('/api/cycles').send({ name: 'Y', program: 'VRS', kinds: ['P2P'], endpointIds: [] })).status).toBe(400);
    expect((await admin.agent.post('/api/cycles').send({ name: 'Y', program: 'VRS', kinds: ['P2P'], endpointIds: [99999] })).status).toBe(400);
    expect((await admin.agent.post('/api/cycles').send({ name: 'Y', program: 'VRS', kinds: ['P2P'], endpointIds: [a.id], copyScopeFrom: 99999 })).status).toBe(400);
  });

  test('an IP CTS cycle needs only a name', async () => {
    const res = await admin.agent.post('/api/cycles').send({ name: 'Jan 2027', program: 'IPCTS' });
    expect(res.status).toBe(201);
    expect(res.body.progress.total).toBe(0);
  });

  test('admins can close a cycle', async () => {
    const res = await admin.agent.patch(`/api/cycles/${first.id}`).send({ status: 'closed' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('closed');
    expect((await tester.agent.patch(`/api/cycles/${first.id}`).send({ status: 'active' })).status).toBe(403);
  });
});

describe('versions', () => {
  test('updating a version keeps the history and records who did it', async () => {
    const { body: cycle } = await admin.agent.post('/api/cycles').send({ name: 'V1', program: 'VRS', kinds: ['P2P'],
      endpointIds: [(await addEndpoint({ provider: 'Bond', os: 'macOS', browser: 'Chrome' })).id] });
    const [{ endpoint }] = (await tester.agent.get(`/api/cycles/${cycle.id}/versions`)).body;

    await tester.agent.post(`/api/cycles/${cycle.id}/versions`).send({ endpointId: endpoint.id, version: '1.0' });
    const res = await tester.agent.post(`/api/cycles/${cycle.id}/versions`).send({ endpointId: endpoint.id, version: '1.1' });
    expect(res.status).toBe(201);

    const [row] = (await tester.agent.get(`/api/cycles/${cycle.id}/versions`)).body;
    expect(row).toMatchObject({ version: '1.1', previousVersion: '1.0', recordedBy: 'Tony' });
    expect((await tester.agent.post(`/api/cycles/${cycle.id}/versions`).send({ endpointId: endpoint.id, version: '' })).status).toBe(400);
  });
});

test('matrix endpoints need a session', async () => {
  expect((await request(ctx.app).get('/api/endpoints')).status).toBe(401);
});
