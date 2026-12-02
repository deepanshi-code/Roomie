import { Router } from 'express';
import { db, transaction } from '../db.js';
import { emitToUser, requireAuth } from '../auth.js';
import { blockUser, emitMatchRemoved } from '../blocking.js';
import { compatibility } from '../matching.js';
import { onMatchEnded } from '../photoFiles.js';
import { limits, TOO_MANY } from '../rateLimit.js';
import { getListingByUser } from '../listings.js';
import {
  getMatchBetween, getMatchForUser, getUserById, isBlockedEitherWay, publicUser,
} from '../users.js';

const router = Router();
const listingSummary = (l) => l && ({
  id: l.id, kind: l.kind, title: l.title, rent: l.rent, deposit: l.deposit, flatType: l.flatType, roomType: l.roomType,
  availableFrom: l.availableFrom, status: l.status, photo: l.photos[0]?.url ?? null,
});
const MAX_MESSAGE = 2000;

const messageDto = (m) => ({
  id: m.id, matchId: m.match_id, senderId: m.sender_id, body: m.body, createdAt: m.created_at,
});

/* --------------------------------- Matches --------------------------------- */

router.get('/matches', requireAuth, (req, res) => {
  const me = getUserById(req.userId);
  const rows = db.prepare(`
    SELECT m.id, m.created_at,
           CASE WHEN m.user_a = ? THEN m.user_b ELSE m.user_a END AS other_id,
           (SELECT body       FROM messages WHERE match_id = m.id ORDER BY id DESC LIMIT 1) AS last_body,
           (SELECT sender_id  FROM messages WHERE match_id = m.id ORDER BY id DESC LIMIT 1) AS last_sender,
           (SELECT created_at FROM messages WHERE match_id = m.id ORDER BY id DESC LIMIT 1) AS last_at
    FROM matches m
    WHERE (m.user_a = ? OR m.user_b = ?)
      -- suspended people are hidden from their matches' lists (like a block) while suspended
      AND NOT EXISTS (SELECT 1 FROM users s WHERE s.id = CASE WHEN m.user_a = ? THEN m.user_b ELSE m.user_a END
                      AND s.suspended_at IS NOT NULL)
  `).all(me.id, me.id, me.id, me.id);

  const matches = rows.map((r) => {
    const other = getUserById(r.other_id);
    return {
      id: r.id,
      createdAt: r.created_at,
      user: publicUser(other, me.id),
      score: compatibility(me, other).score,
      lastMessage: r.last_body ? { body: r.last_body, senderId: r.last_sender, createdAt: r.last_at } : null,
    };
  });
  matches.sort((x, y) => (y.lastMessage?.createdAt ?? y.createdAt).localeCompare(x.lastMessage?.createdAt ?? x.createdAt));
  res.json({ matches });
});

router.get('/matches/:id', requireAuth, (req, res) => {
  const match = getMatchForUser(Number(req.params.id), req.userId);
  if (!match) return res.status(404).json({ error: 'Match not found' });
  const me = getUserById(req.userId);
  const other = getUserById(match.otherId);
  res.json({
    match: { id: match.id, createdAt: match.created_at },
    user: publicUser(other, me.id),
    compatibility: compatibility(me, other),
    // Their listing, so the chat can show what the conversation is about (room, rent, availability).
    listing: listingSummary(getListingByUser(other.id)),
  });
});

router.get('/matches/:id/messages', requireAuth, (req, res) => {
  const match = getMatchForUser(Number(req.params.id), req.userId);
  if (!match) return res.status(404).json({ error: 'Match not found' });
  const rows = db.prepare(`
    SELECT * FROM (SELECT * FROM messages WHERE match_id = ? ORDER BY id DESC LIMIT 200) ORDER BY id ASC
  `).all(match.id);
  res.json({ messages: rows.map(messageDto) });
});

router.post('/matches/:id/messages', requireAuth, (req, res) => {
  const match = getMatchForUser(Number(req.params.id), req.userId);
  if (!match) return res.status(404).json({ error: 'Match not found' });
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!body) return res.status(400).json({ error: 'Message cannot be empty' });
  if (body.length > MAX_MESSAGE) return res.status(400).json({ error: `Message must be under ${MAX_MESSAGE} characters` });
  // Slows down spam bursts; a person typing normally never gets near this.
  if (!limits.message.consume(String(req.userId))) return res.status(429).json(TOO_MANY);

  const info = db.prepare('INSERT INTO messages (match_id, sender_id, body) VALUES (?, ?, ?)')
    .run(match.id, req.userId, body);
  const message = messageDto(db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(info.lastInsertRowid)));
  emitToUser(req, match.otherId, 'message:new', message);
  emitToUser(req, req.userId, 'message:new', message); // sync the sender's other tabs
  res.status(201).json({ message });
});

/** End a connection: removes it and its chat, and hides their listing from you so it doesn't come straight back. */
router.delete('/matches/:id', requireAuth, (req, res) => {
  const match = getMatchForUser(Number(req.params.id), req.userId);
  if (!match) return res.status(404).json({ error: 'Match not found' });
  transaction(() => {
    db.prepare('DELETE FROM matches WHERE id = ?').run(match.id);
    const theirs = db.prepare('SELECT id FROM listings WHERE user_id = ?').get(match.otherId);
    if (theirs) db.prepare('INSERT OR IGNORE INTO hidden_listings (user_id, listing_id) VALUES (?, ?)').run(req.userId, theirs.id);
  });
  onMatchEnded(req.userId, match.otherId);
  // Both sides: the other person's inbox, and the unmatcher's other open tabs.
  emitMatchRemoved(req, match.id, req.userId, match.otherId);
  res.json({ ok: true });
});

/* --------------------------------- Safety ---------------------------------- */

router.post('/blocks', requireAuth, (req, res) => {
  const otherId = Number(req.body?.userId);
  if (!Number.isInteger(otherId) || otherId === req.userId || !getUserById(otherId)) {
    return res.status(400).json({ error: 'Invalid user' });
  }
  blockUser(req, req.userId, otherId);
  res.json({ ok: true });
});

export default router;
