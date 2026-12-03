import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { resetFakeSocket, fakeSocket } from './fakeSocket.js';
import { unexpectedRequests } from './helpers.jsx';

// The real SocketProvider calls io(); tests get a fake socket they can push server events into.
vi.mock('socket.io-client', () => ({ io: () => fakeSocket() }));

// jsdom doesn't implement scrolling; the chat scrolls to the newest message.
if (!Element.prototype.scrollTo) Element.prototype.scrollTo = () => {};

beforeEach(() => {
  resetFakeSocket();
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  const unexpected = unexpectedRequests.splice(0);
  if (unexpected.length) throw new Error(`The app made requests the test didn't expect: ${unexpected.join(', ')}`);
});
