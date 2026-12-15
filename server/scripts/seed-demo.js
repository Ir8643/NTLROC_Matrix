#!/usr/bin/env node
// Loads made-up demo data so there is something to click through without a Drive export:
// a team, a VRS cycle with P2P and VM matrices (some tested, some not) and an IP CTS cycle.
// Safe to run more than once: the import manager skips what is already there.
//   npm run seed-demo -w server
const { createPool } = require('../src/dal/db');
const { createDataAccess } = require('../src/dal');
const { createBusiness } = require('../src/business');

const PEOPLE = [
  { name: 'Enzo R', initials: 'IR', admin: true },
  { name: 'Alex Demo', initials: 'AD' },
  { name: 'Sam Demo', initials: 'SD' },
  { name: 'Jordan Demo', initials: 'JD' },
];

const ENDPOINTS = [
  { provider: 'Provider A', product: 'Desktop App', os: 'Windows', browser: null },
  { provider: 'Provider A', product: 'Web Client', os: 'macOS', browser: 'Chrome' },
  { provider: 'Provider B', product: 'Mobile App', os: 'iOS', browser: null },
  { provider: 'Provider B', product: 'Mobile App', os: 'Android', browser: null },
  { provider: 'Provider C', product: 'Videophone', os: null, browser: null },
  { provider: 'Provider D', product: 'Web Client', os: 'Windows', browser: 'Edge' },
];

const TESTERS = ['IR', 'AD', 'SD', 'JD'];
const OUTCOMES = ['PPP', 'PPP', 'FPP', 'PPP', 'FFF', 'PFP', 'PPP'];

function vrsScenarios() {
  const scenarios = [];
  let n = 0;
  for (const kind of ['P2P', 'VM']) {
    for (const caller of ENDPOINTS) {
      for (const callee of ENDPOINTS) {
        if (caller === callee) continue;
        n += 1;
        // Roughly 60% of pairs already have a result, so filters and progress show something.
        const tested = n % 5 < 3;
        const calls = OUTCOMES[n % OUTCOMES.length];
        const day = String(1 + (n % 14)).padStart(2, '0');
        scenarios.push({
          kind, caller, callee, sortOrder: n, sourceSheet: `${kind} RIT`, sourceCell: null,
          result: tested ? {
            tester: TESTERS[n % TESTERS.length],
            testDate: `2026-12-${day}`,
            callResults: calls,
            finalDisposition: calls.endsWith('PP') || calls === 'PFP' ? 'P' : 'F',
            notes: calls === 'FFF' ? 'Demo: call did not connect, video froze on answer' : null,
          } : null,
        });
      }
    }
  }
  return scenarios;
}

function ipctsCalls() {
  const services = [
    { key: 'Demo Captions Web', provider: 'Provider A', platform: 'Web', configuration: '1-line' },
    { key: 'Demo Captions App', provider: 'Provider B', platform: 'iOS', configuration: '2-line' },
    { key: 'Demo Captions Phone', provider: 'Provider C', platform: 'Phone', configuration: '1-line' },
  ];
  const owners = ['Alex Demo', 'Sam Demo', 'Jordan Demo'];
  return Array.from({ length: 18 }, (_, i) => {
    const done = i < 12;
    const bad = done && i % 5 === 0;
    return {
      testCallNumber: i + 1,
      owners: [owners[i % owners.length]],
      reviewer: done ? 'Enzo R' : null,
      calledAt: done ? `2026-12-${String(8 + (i % 6)).padStart(2, '0')}T${String(9 + (i % 7)).padStart(2, '0')}:30:00` : null,
      clipName: `Demo clip ${i + 1}`,
      service: services[i % services.length],
      caId: done ? `CA${1000 + i}` : null,
      callStatus: done ? (bad ? 'bad' : 'good') : null,
      issue: bad ? 'Demo: captions lagged more than 5 seconds' : null,
      switchToCa: done ? false : null,
      notes: null,
    };
  });
}

(async () => {
  const pool = createPool();
  try {
    const business = createBusiness(createDataAccess({ pool }));
    for (const p of PEOPLE) await business.users.ensure(p);
    const vrs = await business.imports.vrsCycle({ cycleName: 'Demo Fall 2026', scenarios: vrsScenarios() });
    const ipcts = await business.imports.ipctsCalls({ cycleName: 'Demo Dec 2026', calls: ipctsCalls() });
    console.log('Demo data loaded.', JSON.stringify({ vrs, ipcts }));
  } finally {
    await pool.end();
  }
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
