const http = require('http');
const { testContext, signedInAgent } = require('../helpers/app');

let ctx;
let admin;
let tony;
let carly;
let scenarios;
beforeAll(async () => {
  ctx = await testContext();
  admin = await signedInAgent(ctx, { name: 'Enzo', initials: 'IR', role: 'admin' });
  tony = await signedInAgent(ctx, { name: 'Tony', initials: 'TE', role: 'tester' });
  carly = await signedInAgent(ctx, { name: 'Carly', initials: 'CR', role: 'tester' });
  const ids = [];
  for (const provider of ['Purple', 'ZVRS']) {
    ids.push((await admin.agent.post('/api/endpoints').send({ provider, product: 'OneVP' })).body.id);
  }
  const cycle = (await admin.agent.post('/api/cycles').send({ name: 'Live', program: 'VRS', kinds: ['P2P'], endpointIds: ids })).body;
  scenarios = (await admin.agent.get(`/api/cycles/${cycle.id}/scenarios`)).body;
});
afterAll(async () => { await ctx.close(); });

test('the board shows who is testing which scenario right now', async () => {
  expect((await tony.agent.post('/api/activity').send({ scenarioId: scenarios[1].id })).status).toBe(204);
  expect((await carly.agent.post('/api/activity').send({ scenarioId: scenarios[2].id })).status).toBe(204);

  const { body } = await admin.agent.get('/api/activity');
  expect(body.current).toEqual([
    { user: { id: carly.user.id, name: 'Carly', initials: 'CR' }, scenario: expect.objectContaining({ id: scenarios[2].id, cycle: 'Live', kind: 'P2P', caller: 'ZVRS (OneVP / None / None)', callee: 'Purple (OneVP / None / None)' }), startedAt: expect.any(String) },
    { user: { id: tony.user.id, name: 'Tony', initials: 'TE' }, scenario: expect.objectContaining({ id: scenarios[1].id }), startedAt: expect.any(String) },
  ]);
});

test('starting another scenario replaces the old one, and stopping clears it', async () => {
  await carly.agent.post('/api/activity').send({ scenarioId: scenarios[3].id });
  let { body } = await admin.agent.get('/api/activity');
  expect(body.current.find((c) => c.user.name === 'Carly').scenario.id).toBe(scenarios[3].id);

  expect((await carly.agent.delete('/api/activity')).status).toBe(204);
  ({ body } = await admin.agent.get('/api/activity'));
  expect(body.current.map((c) => c.user.name)).toEqual(['Tony']);
});

test('recording a result ends that tester\'s activity and shows in recent results', async () => {
  await tony.agent.post(`/api/scenarios/${scenarios[1].id}/results`).send({ callResults: 'PP' });
  const { body } = await admin.agent.get('/api/activity');
  expect(body.current).toEqual([]);
  expect(body.recent[0]).toMatchObject({ tester: 'Tony', cycle: 'Live', callResults: 'PP', finalDisposition: 'P' });
  expect(body.today).toEqual([{ name: 'Tony', initials: 'TE', results: 1 }]);
});

test('an unknown scenario is rejected', async () => {
  expect((await tony.agent.post('/api/activity').send({ scenarioId: 99999 })).status).toBe(404);
});

test('the stream pushes a message when activity changes', async () => {
  const server = http.createServer(ctx.app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const { cookie } = tony;

  let started = null;
  const received = new Promise((resolve, reject) => {
    const req = http.get({ port, path: '/api/activity/stream', headers: { cookie } }, (res) => {
      expect(res.headers['content-type']).toMatch(/text\/event-stream/);
      let buffer = '';
      res.on('data', (chunk) => {
        buffer += chunk;
        if (buffer.includes('event: ready')) {
          started ||= carly.agent.post('/api/activity').send({ scenarioId: scenarios[2].id }).then((r) => r);
        }
        if (buffer.includes('event: activity')) {
          req.destroy();
          resolve(buffer);
        }
      });
    });
    req.on('error', (err) => { if (err.code !== 'ECONNRESET') reject(err); });
  });

  await expect(received).resolves.toMatch(/event: activity\ndata: \{.*"user":"Carly"/);
  expect((await started).status).toBe(204);
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}, 10000);
