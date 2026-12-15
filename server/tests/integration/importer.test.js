const { freshDatabase } = require('../helpers/db');
const { businessFor } = require('../helpers/business');

let pool;
beforeAll(async () => { pool = await freshDatabase(); });
afterAll(async () => { await pool.end(); });

const purpleOneVP = { provider: 'Purple', product: 'OneVP', os: null, browser: null };
const convoIos = { provider: 'Convo', product: 'Convo Call', os: 'iOS', browser: null };
const zvrsWebChrome = { provider: 'ZVRS', product: 'CloudVP', os: 'Windows', browser: 'Chrome' };

const vrsScenarios = [
  { kind: 'P2P', sourceSheet: 'S', sourceCell: 'Q4', sortOrder: 1, caller: convoIos, callee: purpleOneVP,
    result: { tester: 'TE', testDate: '2026-10-15', finalDisposition: 'P', callResults: 'FPP', notes: 'pixelation first call' } },
  { kind: 'P2P', sourceSheet: 'S', sourceCell: 'R4', sortOrder: 2, caller: convoIos, callee: zvrsWebChrome, result: null },
  { kind: 'VM', sourceSheet: 'S', sourceCell: 'Q4', sortOrder: 1, caller: convoIos, callee: purpleOneVP,
    result: { tester: 'IR', testDate: '2026-10-16', finalDisposition: 'F', callResults: 'FF', notes: null } },
];

async function count(table) {
  const { rows } = await pool.query(`SELECT count(*)::int AS n FROM ${table}`);
  return rows[0].n;
}

describe('importVrsCycle', () => {
  test('creates the cycle, endpoints, scenarios, results and testers', async () => {
    const summary = await businessFor(pool).imports.vrsCycle({ cycleName: 'SeptDec2026', scenarios: vrsScenarios });
    expect(summary).toEqual({ cycleId: expect.any(Number), endpoints: 3, scenarios: 3, results: 2, newUsers: ['IR', 'TE'] });

    const { rows } = await pool.query(`
      SELECT s.kind, ce.label AS caller, ee.label AS callee, u.initials, r.call_results, r.pass_calls, r.final_disposition
      FROM vrs_scenarios s
      JOIN endpoints ce ON ce.id = s.caller_endpoint_id
      JOIN endpoints ee ON ee.id = s.callee_endpoint_id
      LEFT JOIN vrs_results r ON r.scenario_id = s.id
      LEFT JOIN users u ON u.id = r.tester_id
      ORDER BY s.kind, s.sort_order`);
    expect(rows).toEqual([
      { kind: 'P2P', caller: 'Convo (Convo Call / iOS / None)', callee: 'Purple (OneVP / None / None)', initials: 'TE', call_results: 'FPP', pass_calls: 2, final_disposition: 'P' },
      { kind: 'P2P', caller: 'Convo (Convo Call / iOS / None)', callee: 'ZVRS (CloudVP / Windows / Chrome)', initials: null, call_results: null, pass_calls: null, final_disposition: null },
      { kind: 'VM', caller: 'Convo (Convo Call / iOS / None)', callee: 'Purple (OneVP / None / None)', initials: 'IR', call_results: 'FF', pass_calls: 0, final_disposition: 'F' },
    ]);
  });

  test('importing the same sheet again adds nothing', async () => {
    const before = await Promise.all(['endpoints', 'vrs_scenarios', 'vrs_results', 'users'].map(count));
    const summary = await businessFor(pool).imports.vrsCycle({ cycleName: 'SeptDec2026', scenarios: vrsScenarios });
    expect(summary).toMatchObject({ endpoints: 0, scenarios: 0, results: 0, newUsers: [] });
    expect(await Promise.all(['endpoints', 'vrs_scenarios', 'vrs_results', 'users'].map(count))).toEqual(before);
  });

  test('a later export adds only the new results', async () => {
    const later = [{ ...vrsScenarios[1], result: { tester: 'TE', testDate: '2026-10-20', finalDisposition: 'P', callResults: 'P', notes: null } }];
    const summary = await businessFor(pool).imports.vrsCycle({ cycleName: 'SeptDec2026', scenarios: later });
    expect(summary).toMatchObject({ scenarios: 0, results: 1 });
  });

  test('records the importing user in the audit log', async () => {
    const { rows: [admin] } = await pool.query("INSERT INTO users (name, initials, role) VALUES ('Enzo Admin', 'EA', 'admin') RETURNING id");
    await businessFor(pool).imports.vrsCycle({ cycleName: 'JanApr2027', scenarios: vrsScenarios.slice(0, 1), actorId: admin.id });
    const { rows } = await pool.query("SELECT count(*)::int AS n FROM audit_log WHERE table_name = 'vrs_scenarios' AND actor_id = $1", [admin.id]);
    expect(rows[0].n).toBe(1);
  });
});

describe('importIpctsCalls', () => {
  const calls = [
    { testCallNumber: 143000, owners: ['Alexis'], reviewer: 'Tony', calledAt: '2026-12-11T08:57:00', clipName: '143ASLInterpret',
      service: { key: 'captioncall_wireline', provider: 'CaptionCall', platform: 'Wireline', configuration: 'Wired Ethernet and PSTN' },
      caId: '2057642a', callStatus: 'good', issue: null, switchToCa: null, notes: null },
    { testCallNumber: 143034, owners: ['Alexis', 'Adam'], reviewer: 'Innocenzio', calledAt: '2026-12-11T10:48:00', clipName: '143ASLInterpret',
      service: { key: 'captioncall_wireline', provider: 'CaptionCall', platform: 'Wireline', configuration: 'Wired Ethernet and PSTN' },
      caId: null, callStatus: 'bad', issue: 'Wrong application', switchToCa: false, notes: null },
  ];

  test('creates calls, services and owners, and matches existing people by name', async () => {
    // VRS sheets use initials and IP CTS sheets use first names; once someone's full name
    // is filled in on their user record, both sheets resolve to the same person.
    await pool.query("UPDATE users SET name = 'Tony' WHERE initials = 'TE'");
    const summary = await businessFor(pool).imports.ipctsCalls({ cycleName: 'Dec 2026', calls });
    expect(summary).toEqual({ cycleId: expect.any(Number), calls: 2, updated: 0, services: 1, newUsers: ['Adam', 'Alexis', 'Innocenzio'] });

    const { rows } = await pool.query(`
      SELECT c.test_call_number, c.call_status, array_agg(u.name ORDER BY u.name) AS owners
      FROM ipcts_test_calls c JOIN ipcts_call_owners o ON o.test_call_id = c.id JOIN users u ON u.id = o.user_id
      GROUP BY c.id ORDER BY c.test_call_number`);
    expect(rows).toEqual([
      { test_call_number: 143000, call_status: 'good', owners: ['Alexis'] },
      { test_call_number: 143034, call_status: 'bad', owners: ['Adam', 'Alexis'] },
    ]);
  });

  test('re-importing updates changed calls instead of duplicating them', async () => {
    const changed = [{ ...calls[0], callStatus: 'bad', issue: 'Captions lagged' }, calls[1]];
    const summary = await businessFor(pool).imports.ipctsCalls({ cycleName: 'Dec 2026', calls: changed });
    expect(summary).toMatchObject({ calls: 0, updated: 1, services: 0, newUsers: [] });
    const { rows } = await pool.query('SELECT call_status, issue FROM ipcts_test_calls WHERE test_call_number = 143000');
    expect(rows[0]).toEqual({ call_status: 'bad', issue: 'Captions lagged' });
  });
});
