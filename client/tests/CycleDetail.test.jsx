import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '../src/App';
import { admin, tester, mockApi, renderAt } from './helpers';

const cycle = { id: 1, name: 'SeptDec2026', program: 'VRS', status: 'active', progress: { total: 3, done: 1, passed: 1, failed: 0, remaining: 2 } };
const scenarios = [
  { id: 100, kind: 'P2P', inScope: true, caller: { id: 10, label: 'Purple (OneVP / None / None)' }, callee: { id: 11, label: 'Tive (None / iOS / None)' },
    assignee: null, latest: null, attempts: 0 },
  { id: 101, kind: 'P2P', inScope: true, caller: { id: 11, label: 'Tive (None / iOS / None)' }, callee: { id: 10, label: 'Purple (OneVP / None / None)' },
    assignee: { id: 2, name: 'Tony', initials: 'TE' }, latest: { finalDisposition: 'P', callResults: 'FPP', testDate: '2026-12-15', tester: 'Tony', testerInitials: 'TE', notes: 'minor pixelation' }, attempts: 1 },
  { id: 102, kind: 'VM', inScope: false, caller: { id: 10, label: 'Purple (OneVP / None / None)' }, callee: { id: 10, label: 'Purple (OneVP / None / None)' },
    assignee: null, latest: null, attempts: 0 },
];

// Waits until the scenario rows (not just the header) are on screen.
async function loadedRows() {
  await screen.findAllByText('Tive (None / iOS / None)');
  return screen.getAllByRole('row');
}

function routes(user, extra = {}) {
  return { '/api/session': user, '/api/cycles/1': cycle, '/api/cycles/1/scenarios': scenarios, ...extra };
}

test('shows the scenarios with their latest result', async () => {
  mockApi(routes(tester));
  renderAt(<AppRoutes />, '/cycles/1');
  expect(await screen.findByRole('heading', { name: 'SeptDec2026' })).toBeInTheDocument();
  const rows = await loadedRows();
  expect(rows).toHaveLength(1 + 3);
  expect(within(rows[2]).getByText('FPP')).toBeInTheDocument();
  expect(within(rows[2]).getByText('Pass')).toBeInTheDocument();
  expect(within(rows[2]).getByText('TE')).toBeInTheDocument();
  expect(within(rows[3]).getByText('Out of scope')).toBeInTheDocument();
});

test('a tester records a P/F result for a scenario', async () => {
  const api = mockApi(routes(tester, {
    'POST /api/scenarios/100/results': (body) => ({ status: 201, body: { id: 1, ...body } }),
  }));
  renderAt(<AppRoutes />, '/cycles/1');
  const rows = await loadedRows();
  await userEvent.click(within(rows[1]).getByRole('button', { name: /record result/i }));
  const dialog = await screen.findByRole('dialog');

  const field = within(dialog).getByLabelText(/call results/i);
  await userEvent.type(field, 'fpx');
  expect(within(dialog).getByText(/only P and F/i)).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: /save/i })).toBeDisabled();

  await userEvent.clear(field);
  await userEvent.type(field, 'fpp');
  expect(within(dialog).getByText('2 passed, 1 failed')).toBeInTheDocument();
  await userEvent.type(within(dialog).getByLabelText(/notes/i), 'pixelation on first call');
  await userEvent.click(within(dialog).getByRole('button', { name: /save/i }));

  const post = api.calls.find((c) => c.method === 'POST');
  expect(post.body).toEqual({ callResults: 'FPP', finalDisposition: 'P', notes: 'pixelation on first call', testDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
  expect(api.calls.filter((c) => c.path === '/api/cycles/1/scenarios').length).toBeGreaterThan(1);
});

test('a tester tells the team what they are testing now', async () => {
  const api = mockApi(routes(tester, { 'POST /api/activity': { status: 204, body: null } }));
  renderAt(<AppRoutes />, '/cycles/1');
  const rows = await loadedRows();
  await userEvent.click(within(rows[1]).getByRole('button', { name: /testing now/i }));
  expect(api.calls.find((c) => c.path === '/api/activity').body).toEqual({ scenarioId: 100 });
});

test('a tester can claim an unassigned scenario', async () => {
  const api = mockApi(routes(tester, { 'PATCH /api/scenarios/100': (body) => ({ id: 100, ...body }) }));
  renderAt(<AppRoutes />, '/cycles/1');
  const rows = await loadedRows();
  await userEvent.click(within(rows[1]).getByRole('button', { name: /claim/i }));
  expect(api.calls.find((c) => c.method === 'PATCH').body).toEqual({ assignedTo: 2 });
});

test('only admins can change scope', async () => {
  const api = mockApi(routes(admin, { 'PATCH /api/scenarios/102': (body) => ({ id: 102, ...body }) }));
  renderAt(<AppRoutes />, '/cycles/1');
  const rows = await loadedRows();
  await userEvent.click(within(rows[3]).getByRole('checkbox', { name: /in scope/i }));
  expect(api.calls.find((c) => c.method === 'PATCH').body).toEqual({ inScope: true });
});

test('filters by status and searches by endpoint', async () => {
  const api = mockApi(routes(tester));
  renderAt(<AppRoutes />, '/cycles/1');
  await loadedRows();
  await userEvent.type(screen.getByLabelText(/search/i), 'tive (none');
  // Both P2P rows involve Tive; the VM self-call does not.
  expect(screen.getAllByRole('row')).toHaveLength(1 + 2);

  await userEvent.click(screen.getByRole('button', { name: 'Untested' }));
  const last = api.calls.filter((c) => c.path === '/api/cycles/1/scenarios').at(-1);
  expect(last.query).toBe('?status=untested');
});

test('the versions tab lets anyone update an app version', async () => {
  const api = mockApi(routes(tester, {
    '/api/cycles/1/versions': [
      { endpoint: { id: 10, label: 'Purple (OneVP / None / None)', provider: 'Purple' }, version: '1.5.0-r2519', previousVersion: null, recordedBy: 'Enzo', recordedAt: '2026-12-01T10:00:00Z' },
    ],
    'POST /api/cycles/1/versions': (body) => ({ status: 201, body }),
  }));
  renderAt(<AppRoutes />, '/cycles/1');
  await userEvent.click(await screen.findByRole('tab', { name: /versions/i }));
  expect(await screen.findByText('1.5.0-r2519')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /update version for Purple \(OneVP/i }));
  const input = screen.getByLabelText(/new version/i);
  await userEvent.clear(input);
  await userEvent.type(input, '1.6.0{Enter}');
  expect(api.calls.find((c) => c.method === 'POST').body).toEqual({ endpointId: 10, version: '1.6.0' });
});
