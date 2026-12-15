import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '../src/App';
import { admin, mockApi, renderAt } from './helpers';

const cycles = [
  { id: 1, name: 'SeptDec2026', program: 'VRS', status: 'active', progress: { total: 726, done: 700, passed: 690, failed: 10, remaining: 26 } },
  { id: 2, name: 'Dec 2026', program: 'IPCTS', status: 'active', progress: { total: 84, done: 70, passed: 69, failed: 1, remaining: 14 } },
];

test('asks you to sign in by picking your name, then shows the app', async () => {
  let signedIn = false;
  const api = mockApi({
    '/api/session': () => (signedIn ? admin : { status: 401, body: { error: 'Please sign in' } }),
    '/api/session/people': [{ id: 1, name: 'Enzo', initials: 'IR' }, { id: 2, name: 'Tony', initials: 'TE' }],
    'POST /api/session': () => { signedIn = true; return admin; },
    '/api/cycles': cycles,
  });
  renderAt(<AppRoutes />);
  await userEvent.click(await screen.findByRole('button', { name: /Enzo/ }));
  expect(await screen.findByText('SeptDec2026')).toBeInTheDocument();
  expect(api.calls.find((c) => c.method === 'POST').body).toEqual({ userId: 1 });
  expect(screen.getByText('Enzo')).toBeInTheDocument();
  for (const link of ['Cycles', 'Activity', 'People', 'Audit log']) {
    expect(screen.getByRole('link', { name: link })).toBeInTheDocument();
  }
});

test('the cycles page lists each cycle with its progress', async () => {
  mockApi({ '/api/session': admin, '/api/cycles': cycles });
  renderAt(<AppRoutes />, '/cycles');
  expect(await screen.findByText('SeptDec2026')).toBeInTheDocument();
  expect(screen.getByText('700 of 726 done · 10 failed · 26 left')).toBeInTheDocument();
  expect(screen.getByText('70 of 84 done · 1 failed · 14 left')).toBeInTheDocument();
});

test('the cycles page explains when the API cannot be reached', async () => {
  mockApi({ '/api/session': admin, '/api/cycles': { status: 500, body: { error: 'Something went wrong' } } });
  renderAt(<AppRoutes />, '/cycles');
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't load cycles/i);
});
