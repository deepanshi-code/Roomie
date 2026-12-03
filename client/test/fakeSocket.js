// A stand-in for a Socket.IO client: records what the app emits and lets a test push server events.
let current = null;

function createFakeSocket() {
  const listeners = new Map();
  return {
    emitted: [],
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
    },
    off(event, fn) { listeners.get(event)?.delete(fn); },
    emit(event, payload) { this.emitted.push({ event, payload }); },
    disconnect() { listeners.clear(); },
    /** Simulate the server sending `event` to this client. */
    serverEmit(event, payload) {
      for (const fn of [...(listeners.get(event) ?? [])]) fn(payload);
    },
    listenerCount(event) { return listeners.get(event)?.size ?? 0; },
  };
}

export function resetFakeSocket() { current = createFakeSocket(); }
export function fakeSocket() {
  if (!current) resetFakeSocket();
  return current;
}
