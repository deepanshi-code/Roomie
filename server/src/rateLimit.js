/**
 * Small in-memory fixed-window rate limiter.
 *
 * Why in-memory: the app runs as a single Node process, so a Map is enough and needs no extra
 * service. If it ever runs on several instances, move the counters to a shared store (e.g. Redis),
 * otherwise each instance gets its own budget. Counters also reset when the server restarts.
 *
 * Memory: expired windows are swept on a timer (unref'd, so it never keeps the process alive),
 * not on every hit, and each limiter holds at most `maxEntries` keys. When that cap is reached the
 * oldest key is dropped. Trade-off: someone able to create `maxEntries` fresh keys inside one
 * window could push an older counter out early; the cap is set well above normal traffic.
 */
export const TOO_MANY = { error: 'Too many attempts. Please wait a few minutes and try again.' };

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

export function createLimiter({ windowMs, max, maxEntries = 50_000, sweepMs = Math.min(windowMs, MIN) }) {
  const hits = new Map(); // key -> { count, resetAt }; Map keeps insertion order, oldest first

  const entry = (key, now) => {
    const e = hits.get(key);
    if (e && e.resetAt > now) return e;
    if (e) hits.delete(key);
    return null;
  };

  const sweep = (now = Date.now()) => {
    for (const [k, e] of hits) if (e.resetAt <= now) hits.delete(k);
  };
  const timer = setInterval(sweep, sweepMs);
  timer.unref?.();

  return {
    windowMs,
    max,
    maxEntries,
    get size() { return hits.size; },
    /** True when `key` has used up its budget for the current window. */
    isLimited(key, now = Date.now()) {
      return (entry(key, now)?.count ?? 0) >= max;
    },
    /** Count one attempt against `key`. */
    hit(key, now = Date.now()) {
      const e = entry(key, now);
      if (e) { e.count += 1; return; }
      if (hits.size >= maxEntries) hits.delete(hits.keys().next().value); // drop the oldest
      hits.set(key, { count: 1, resetAt: now + windowMs });
    },
    /** Take back one counted attempt (e.g. it turned out not to be a failure). */
    undo(key, now = Date.now()) {
      const e = entry(key, now);
      if (e && e.count > 0) e.count -= 1;
    },
    /** Count an attempt and report whether it is allowed (false = over the limit). */
    consume(key, now = Date.now()) {
      if (this.isLimited(key, now)) return false;
      this.hit(key, now);
      return true;
    },
    sweep,
    reset(key) { hits.delete(key); },
    clear() { hits.clear(); },
    stop() { clearInterval(timer); },
  };
}

/** The app's limits. Tests can call resetRateLimits() between cases. */
export const limits = {
  // Failed logins. All three are hard limits (a correct password is refused too while limited).
  failedLoginIp: createLimiter({ windowMs: 15 * MIN, max: 30 }), // per IP, any email
  failedLogin: createLimiter({ windowMs: 15 * MIN, max: 10 }), // per IP + email
  failedLoginEmail: createLimiter({ windowMs: HOUR, max: 50 }), // per email, across all IPs
  register: createLimiter({ windowMs: HOUR, max: 20 }), // per IP
  message: createLimiter({ windowMs: MIN, max: 40 }), // per user
  report: createLimiter({ windowMs: 24 * HOUR, max: 10 }), // per user
  request: createLimiter({ windowMs: 24 * HOUR, max: 25 }), // connection requests sent, per user
  deleteAccount: createLimiter({ windowMs: 15 * MIN, max: 5 }), // wrong passwords, per user
};

export function resetRateLimits() {
  for (const l of Object.values(limits)) l.clear();
}
