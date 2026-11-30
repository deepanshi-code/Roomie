import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { signToken, wrap } from '../auth.js';
import { SUSPENDED_ERROR, TERMS_VERSION } from '../policy.js';
import { limits, TOO_MANY } from '../rateLimit.js';
import { getUserById } from '../users.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL = 254; // longest valid email address (RFC 5321 path limit)

router.post('/register', wrap(async (req, res) => {
  // Counted per IP before any work, so scripted sign-ups can't also burn CPU on bcrypt.
  if (!limits.register.consume(req.ip ?? 'unknown')) return res.status(429).json(TOO_MANY);
  const { email, password, name, acceptTerms } = req.body ?? {};
  if (typeof email !== 'string' || email.trim().length > MAX_EMAIL || !EMAIL_RE.test(email.trim())) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be 8–128 characters' });
  }
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 50) {
    return res.status(400).json({ error: 'Enter your name (max 50 characters)' });
  }
  // Explicit consent: must be the boolean true, not just a truthy value.
  if (acceptTerms !== true) {
    return res.status(400).json({ error: 'Please confirm you are 18+ and accept the Terms and Privacy Policy' });
  }
  const cleanEmail = email.trim().toLowerCase();
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(cleanEmail)) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }
  const hash = await bcrypt.hash(password, 10);
  const info = db.prepare('INSERT INTO users (email, password_hash, name, terms_version, terms_accepted_at) VALUES (?, ?, ?, ?, ?)')
    .run(cleanEmail, hash, name.trim(), TERMS_VERSION, new Date().toISOString());
  const user = getUserById(Number(info.lastInsertRowid));
  res.status(201).json({ token: signToken(user.id), user });
}));

router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body ?? {};
  // Over-long strings are rejected before they become limiter keys (memory) or reach bcrypt.
  if ((typeof email === 'string' && email.length > MAX_EMAIL) || (typeof password === 'string' && password.length > 1024)) {
    return res.status(400).json({ error: 'Invalid email or password' });
  }
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const ip = req.ip ?? 'unknown';
  // Three hard limits on failed logins:
  //   per IP + email – slows guessing one account from one network (a correct password from
  //                    another network still works),
  //   per IP         – stops one network spraying guesses across many accounts,
  //   per email      – caps guesses against one account spread over many IPs.
  const checks = [
    [limits.failedLoginIp, ip],
    [limits.failedLogin, `${ip}|${cleanEmail}`],
    [limits.failedLoginEmail, cleanEmail],
  ];
  if (checks.some(([l, key]) => l.isLimited(key))) return res.status(429).json(TOO_MANY);
  // Count the attempt before the (slow) password check so parallel guesses can't slip past the
  // limit; a successful login takes it back again, so only failures add up.
  for (const [l, key] of checks) l.hit(key);

  const row = cleanEmail ? db.prepare('SELECT id, password_hash, suspended_at FROM users WHERE email = ?').get(cleanEmail) : null;
  // Same message whether the email or the password is wrong, so emails can't be enumerated.
  const ok = row && typeof password === 'string' && await bcrypt.compare(password, row.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid email or password' });
  // Success: clear this IP + email, and un-count this attempt for the IP and the email. They are
  // not reset outright, so logging in to your own account can't wipe failures you made elsewhere.
  limits.failedLogin.reset(checks[1][1]);
  limits.failedLoginIp.undo(ip);
  limits.failedLoginEmail.undo(cleanEmail);
  // Only told after the right password, so suspension can't be probed with a guess.
  if (row.suspended_at) return res.status(403).json({ error: SUSPENDED_ERROR });
  res.json({ token: signToken(row.id), user: getUserById(row.id) });
}));

export default router;
