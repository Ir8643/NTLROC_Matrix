import { vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import { theme } from '../src/theme';
import { AuthProvider } from '../src/auth';

// Replaces fetch with canned responses. Keys are "METHOD /api/path" or just "/api/path" for GET.
// A value may be JSON, or a function (body, url) returning JSON or { status, body }.
export function mockApi(routes) {
  const calls = [];
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
    const u = new URL(url, 'http://localhost');
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : undefined;
    calls.push({ method, path: u.pathname, query: u.search, body });
    const handler = routes[`${method} ${u.pathname}`] ?? (method === 'GET' ? routes[u.pathname] : undefined);
    if (handler === undefined) return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 });
    let out = typeof handler === 'function' ? handler(body, u) : handler;
    if (!(out && typeof out === 'object' && 'status' in out && 'body' in out)) out = { status: 200, body: out };
    if (out.status === 204) return new Response(null, { status: 204 });
    return new Response(JSON.stringify(out.body), { status: out.status, headers: { 'Content-Type': 'application/json' } });
  });
  spy.calls = calls;
  return spy;
}

export const admin = { id: 1, name: 'Enzo', initials: 'IR', role: 'admin', active: true };
export const tester = { id: 2, name: 'Tony', initials: 'TE', role: 'tester', active: true };

export function renderAt(ui, path = '/') {
  return render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}
