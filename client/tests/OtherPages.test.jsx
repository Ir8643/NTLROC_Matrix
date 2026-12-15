import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '../src/App';
import { admin, tester, mockApi, renderAt } from './helpers';

const board = {
  current: [{ user: { id: 2, name: 'Tony', initials: 'TE' }, startedAt: new Date().toISOString(),
    scenario: { id: 100, cycle: 'SeptDec2026', cycleId: 1, kind: 'P2P', caller: 'Purple (OneVP / None / None)', callee: 'Tive (None / iOS / None)' } }],
  recent: [{ id: 9, at: new Date().toISOString(), tester: 'Carly', cycle: 'SeptDec2026', kind: 'VM',
    caller: 'ZVRS (OneVP / None / None)', callee: 'Purple (OneVP / None / None)', callResults: 'FF', finalDisposition: 'F' }],
  today: [{ name: 'Carly', initials: 'CR', results: 4 }],
};

describe('activity board', () => {
  test('shows who is testing what, today\'s counts and recent results', async () => {
    mockApi({ '/api/session': admin, '/api/activity': board });
    renderAt(<AppRoutes />, '/activity');
    expect(await screen.findByText(/Purple \(OneVP \/ None \/ None\) → Tive/)).toBeInTheDocument();
    expect(screen.getByText('Tony')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /stop/i })).not.toBeInTheDocument();
    expect(screen.getByText('4 results')).toBeInTheDocument();
    expect(screen.getByText('FF')).toBeInTheDocument();
  });

  test('reloads when the server says something changed', async () => {
    const api = mockApi({ '/api/session': tester, '/api/activity': board });
    renderAt(<AppRoutes />, '/activity');
    await screen.findByText('FF');
    const before = api.calls.filter((c) => c.path === '/api/activity').length;
    const stream = EventSource.instances.find((e) => e.url === '/api/activity/stream');
    await act(async () => stream.emit('activity'));
    expect(api.calls.filter((c) => c.path === '/api/activity').length).toBe(before + 1);
  });

  test('you can stop your own "testing now" marker', async () => {
    const api = mockApi({ '/api/session': tester, '/api/activity': board, 'DELETE /api/activity': { status: 204, body: null } });
    renderAt(<AppRoutes />, '/activity');
    await userEvent.click(await screen.findByRole('button', { name: /stop/i }));
    expect(api.calls.some((c) => c.method === 'DELETE' && c.path === '/api/activity')).toBe(true);
  });
});

describe('people', () => {
  const people = [
    { id: 1, name: 'Enzo', initials: 'IR', email: null, role: 'admin', active: true },
    { id: 2, name: 'Tony', initials: 'TE', email: null, role: 'tester', active: true },
  ];

  test('an admin adds a person', async () => {
    const api = mockApi({ '/api/session': admin, '/api/users': people, 'POST /api/users': (body) => ({ status: 201, body: { id: 3, active: true, ...body } }) });
    renderAt(<AppRoutes />, '/people');
    await userEvent.click(await screen.findByRole('button', { name: /add person/i }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/full name/i), 'Carly Ross');
    await userEvent.type(within(dialog).getByLabelText(/initials/i), 'CR');
    await userEvent.click(within(dialog).getByRole('button', { name: /save/i }));
    expect(api.calls.find((c) => c.method === 'POST').body).toEqual({ name: 'Carly Ross', initials: 'CR', role: 'tester' });
  });

  test('an admin deactivates a person', async () => {
    const api = mockApi({ '/api/session': admin, '/api/users': people, 'PATCH /api/users/2': (body) => ({ ...people[1], ...body }) });
    renderAt(<AppRoutes />, '/people');
    const row = (await screen.findByText('Tony')).closest('tr');
    await userEvent.click(within(row).getByRole('checkbox', { name: /active/i }));
    expect(api.calls.find((c) => c.method === 'PATCH').body).toEqual({ active: false });
  });

  test('testers see the list without edit controls', async () => {
    mockApi({ '/api/session': tester, '/api/users': people });
    renderAt(<AppRoutes />, '/people');
    await screen.findByText('Enzo');
    expect(screen.queryByRole('button', { name: /add person/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});

describe('audit log', () => {
  test('shows who changed what, and filters by table', async () => {
    const api = mockApi({
      '/api/session': tester,
      '/api/audit': (body, url) => ({
        entries: [{ id: 7, count: 1, table: 'endpoint_versions', recordId: 3, action: 'INSERT', actor: 'Tony', changedAt: '2026-12-15T15:00:00Z', changes: [], data: { version: '1.6.0' } },
          { id: 6, count: 1, table: 'users', recordId: 2, action: 'UPDATE', actor: 'Enzo', changedAt: '2026-12-15T14:00:00Z', changes: [{ field: 'name', from: 'TE', to: 'Tony' }], data: {} },
          { id: 5, count: 1936, table: 'vrs_scenarios', recordId: 9, action: 'INSERT', actor: 'Enzo', changedAt: '2026-12-15T13:00:00Z', changes: [], data: null }]
          .filter((e) => !url.searchParams.get('table') || e.table === url.searchParams.get('table')),
        nextBefore: null,
      }),
    });
    renderAt(<AppRoutes />, '/audit');
    expect(await screen.findByText('name: TE → Tony')).toBeInTheDocument();
    expect(screen.getByText('Added version 1.6.0')).toBeInTheDocument();
    expect(screen.getByText('Added 1,936 scenarios in one go')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/what changed/i));
    await userEvent.click(await screen.findByRole('option', { name: 'People' }));
    expect(api.calls.at(-1).query).toBe('?table=users');
  });
});
