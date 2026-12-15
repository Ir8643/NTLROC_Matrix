import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '../src/App';
import { admin, tester, mockApi, renderAt } from './helpers';

const cycles = [{ id: 1, name: 'SeptDec2026', program: 'VRS', status: 'active', progress: { total: 2, done: 0, passed: 0, failed: 0, remaining: 2 } }];
const endpoints = [
  { id: 10, provider: 'Purple', label: 'Purple (OneVP / None / None)' },
  { id: 11, provider: 'Tive', label: 'Tive (None / iOS / None)' },
  { id: 12, provider: 'ZVRS', label: 'ZVRS (OneVP / None / None)' },
];

test('testers do not see the new cycle button', async () => {
  mockApi({ '/api/session': tester, '/api/cycles': cycles });
  renderAt(<AppRoutes />, '/cycles');
  await screen.findByText('SeptDec2026');
  expect(screen.queryByRole('button', { name: /new cycle/i })).not.toBeInTheDocument();
});

test('an admin creates a VRS matrix from endpoints, copying scope from the last cycle', async () => {
  const api = mockApi({
    '/api/session': admin,
    '/api/cycles': cycles,
    '/api/endpoints': endpoints,
    'POST /api/cycles': (body) => ({ status: 201, body: { id: 5, ...body, progress: { total: 9, done: 0, passed: 0, failed: 0, remaining: 9 } } }),
    '/api/cycles/5': { id: 5, name: 'JanApr2027', program: 'VRS', status: 'active', progress: { total: 9, done: 0, passed: 0, failed: 0, remaining: 9 } },
    '/api/cycles/5/scenarios': [],
  });
  renderAt(<AppRoutes />, '/cycles');
  await userEvent.click(await screen.findByRole('button', { name: /new cycle/i }));
  const dialog = await screen.findByRole('dialog');

  await userEvent.type(within(dialog).getByLabelText(/name/i), 'JanApr2027');
  await userEvent.click(within(dialog).getByRole('checkbox', { name: 'VM' }));
  await userEvent.click(await within(dialog).findByRole('button', { name: /select all endpoints/i }));
  expect(within(dialog).getByText(/3 endpoints · 9 pairs per kind/)).toBeInTheDocument();
  await userEvent.click(within(dialog).getByRole('button', { name: /create/i }));

  const post = api.calls.find((c) => c.method === 'POST' && c.path === '/api/cycles');
  expect(post.body).toEqual({ name: 'JanApr2027', program: 'VRS', kinds: ['P2P', 'VM'], endpointIds: [10, 11, 12], copyScopeFrom: 1 });
  expect(await screen.findByRole('heading', { name: 'JanApr2027' })).toBeInTheDocument();
});

test('shows the server\'s message when creation fails', async () => {
  mockApi({
    '/api/session': admin, '/api/cycles': cycles, '/api/endpoints': endpoints,
    'POST /api/cycles': { status: 409, body: { error: 'That already exists' } },
  });
  renderAt(<AppRoutes />, '/cycles');
  await userEvent.click(await screen.findByRole('button', { name: /new cycle/i }));
  const dialog = await screen.findByRole('dialog');
  await userEvent.type(within(dialog).getByLabelText(/name/i), 'SeptDec2026');
  await userEvent.click(await within(dialog).findByRole('button', { name: /select all endpoints/i }));
  await userEvent.click(within(dialog).getByRole('button', { name: /create/i }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('That already exists');
});
