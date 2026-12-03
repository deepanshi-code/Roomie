// Test helpers: a fake API server (stubbed fetch), and rendering a page inside the app's real
// providers (AuthProvider, SocketProvider) and router.
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthProvider, useAuth } from '../src/context/AuthContext.jsx';
import { SocketProvider } from '../src/context/SocketContext.jsx';
import { fakeSocket } from './fakeSocket.js';
import meta from './fixtures/meta.json';
import me from './fixtures/me.json';

/** Requests that matched no route in the current test (checked after each test in setup.js). */
export const unexpectedRequests = [];

/** Deep copy, so a test can change fixture data without affecting other tests. */
export const copy = (x) => structuredClone(x);

/**
 * Replace fetch with a small fake API. `routes` maps "METHOD /path" (path may contain :params) to a
 * handler `(req) => body` or `(req) => ({ status, body })`. GET /meta and GET /me are answered with
 * the fixtures unless overridden. Returns `calls`, every request the app made (with parsed JSON body).
 * A request with no matching route fails the test loudly instead of hanging.
 */
export function mockApi(routes = {}) {
  const table = { 'GET /meta': () => meta, 'GET /me': () => me, ...routes };
  const compiled = Object.entries(table).map(([key, handler]) => {
    const [method, pattern] = key.split(' ');
    const names = [];
    const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; })}$`);
    return { method, re, names, handler };
  });
  const calls = [];
  const fetchStub = vi.fn(async (url, init = {}) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const fullPath = String(url).replace(/^\/api/, '');
    const [path, query = ''] = fullPath.split('?');
    const body = init.body ? JSON.parse(init.body) : undefined;
    const req = { method, path, query: new URLSearchParams(query), body, headers: init.headers ?? {} };
    calls.push(req);
    for (const r of compiled) {
      const m = r.method === method && path.match(r.re);
      if (!m) continue;
      req.params = Object.fromEntries(r.names.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
      const out = await r.handler(req);
      const { status = 200, body: resBody } = out && typeof out === 'object' && 'status' in out && 'body' in out ? out : { body: out };
      return new Response(JSON.stringify(resBody ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
    }
    // The app usually catches failed requests and shows an error, which could hide a missing route,
    // so it is also recorded and setup.js fails the test afterwards.
    unexpectedRequests.push(`${method} ${fullPath}`);
    throw new Error(`Unexpected request in test: ${method} ${fullPath}`);
  });
  vi.stubGlobal('fetch', fetchStub);
  return { calls, fetch: fetchStub };
}

/** Requests the app made, filtered by method and path (string or RegExp). */
export const callsTo = (calls, method, path) => calls.filter((c) => c.method === method
  && (path instanceof RegExp ? path.test(c.path) : c.path === path));

function WhenLoggedIn({ children }) {
  const { user } = useAuth();
  return user ? children : <p>Loading account…</p>;
}

/** Shows the current URL, so tests can assert where the app navigated. */
function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}{location.search}</output>;
}

/**
 * Render `element` at `path` (route pattern `route`) as the logged-in demo user, inside the real
 * providers. Other paths render a placeholder naming the URL, so navigation is visible.
 */
export async function renderPage(element, { path, route = path } = {}) {
  localStorage.setItem('roomie_token', 'test-token');
  const view = render(
    <AuthProvider>
      <SocketProvider>
        <MemoryRouter initialEntries={[path]}>
          <WhenLoggedIn>
            <Routes>
              <Route path={route} element={element} />
              <Route path="*" element={<p>Other page</p>} />
            </Routes>
            <LocationProbe />
          </WhenLoggedIn>
        </MemoryRouter>
      </SocketProvider>
    </AuthProvider>,
  );
  await screen.findByTestId('location'); // the account has loaded
  return view;
}

/** Push a server event through the fake socket, as the real server would. */
export async function serverEmits(event, payload) {
  await act(async () => { fakeSocket().serverEmit(event, payload); });
}

export const currentPath = () => screen.getByTestId('location').textContent;
