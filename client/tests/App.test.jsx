import { screen } from '@testing-library/react';
import { AppRoutes } from '../src/App';
import { mockApi, renderAt } from './helpers';

const cycles = [
  { id: 1, name: 'SeptDec2026', program: 'VRS', status: 'active', progress: { total: 726, done: 700, passed: 690, failed: 10, remaining: 26 } },
  { id: 2, name: 'Dec 2026', program: 'IPCTS', status: 'active', progress: { total: 84, done: 70, passed: 69, failed: 1, remaining: 14 } },
];

test('shows the navigation', async () => {
  mockApi({ '/api/cycles': cycles });
  renderAt(<AppRoutes />);
  expect(screen.getByText('NTLROC Test Tracker')).toBeInTheDocument();
  for (const link of ['Cycles', 'Activity', 'People', 'Audit log']) {
    expect(screen.getByRole('link', { name: link })).toBeInTheDocument();
  }
});

test('the cycles page lists each cycle with its progress', async () => {
  mockApi({ '/api/cycles': cycles });
  renderAt(<AppRoutes />, '/cycles');
  expect(await screen.findByText('SeptDec2026')).toBeInTheDocument();
  expect(screen.getByText('VRS')).toBeInTheDocument();
  expect(screen.getByText('700 of 726 done · 10 failed · 26 left')).toBeInTheDocument();
  expect(screen.getByText('Dec 2026')).toBeInTheDocument();
  expect(screen.getByText('70 of 84 done · 1 failed · 14 left')).toBeInTheDocument();
});

test('the cycles page explains when the API cannot be reached', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
  renderAt(<AppRoutes />, '/cycles');
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't load cycles/i);
});
