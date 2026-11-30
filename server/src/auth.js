import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './config.js';
import { db } from './db.js';
import { SUSPENDED_ERROR } from './policy.js';

const TOKEN_TTL = '7d';

export function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, JWT_SECRET, { expiresIn: TOKEN_TTL });
}

/** Returns the numeric user id, or null if the token is missing/invalid/expired. */
export function verifyToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const id = Number(payload.sub);
    return Number.isInteger(id) ? id : null;
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const userId = verifyToken(token);
  if (!userId) return res.status(401).json({ error: 'Please log in again' });
  // Tokens can outlive their account (it may have been deleted or suspended), so check it.
  const row = db.prepare('SELECT suspended_at FROM users WHERE id = ?').get(userId);
  if (!row) return res.status(401).json({ error: 'Please log in again' });
  if (row.suspended_at) return res.status(403).json({ error: SUSPENDED_ERROR });
  req.userId = userId;
  next();
}

/** Lets async route handlers forward errors to Express 4's error middleware. */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Push a socket event to every open tab of `userId`. Accepts an Express req or the app. */
export function emitToUser(reqOrApp, userId, event, payload) {
  const app = reqOrApp?.app ?? reqOrApp;
  app?.get?.('io')?.to(`user:${userId}`).emit(event, payload);
}
