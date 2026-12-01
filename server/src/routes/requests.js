import { Router } from 'express';
import { db, transaction } from '../db.js';
import { emitToUser, requireAuth } from '../auth.js';
import { compatibility } from '../matching.js';
import { stripControl } from '../policy.js';
import { limits, TOO_MANY } from '../rateLimit.js';
import { MAX_REQUEST_NOTE } from '../listingOptions.js';
import { getListing, getListingByUser, relationBetween } from '../listings.js';
import { getMatchBetween, getUserById, isBlockedEitherWay, publicUser } from '../users.js';

/**
 * Connection requests: the only way two people start talking.
 * Someone sends a request about a listing, with an optional short note. The listing's owner accepts
 * (a connection is created and chat opens, with the note as the first message) or declines (the
 * sender sees "not this time" and can't send another for 30 days).
 */
const router = Router();

const summary = (listing) => listing && ({
  id: listing.id, kind: listing.kind, title: listing.title, rent: listing.rent, availableFrom: listing.availableFrom,
  roomType: listing.roomType, flatType: listing.flatType, photo: listing.photos[0]?.url ?? null,
});

function requestDto(row, meId) {
  const otherId = row.from_id === meId ? row.to_id : row.from_id;
  const me = getUserById(meId);
  const other = getUserById(otherId);
  if (!other) return null;
  return {
    id: row.id,
    direction: row.from_id === meId ? 'sent' : 'received',
    status: row.status,
    note: row.note ?? '',
    createdAt: row.created_at,
    respondedAt: row.responded_at,
    user: publicUser(other, meId),
    // For received requests, the sender's own listing tells you about them; for sent ones, the listing you asked about.
    listing: summary(row.from_id === meId ? getListing(row.listing_id) : getListingByUser(otherId)),
    fit: compatibility(me, other).score,
    matchId: row.status === 'accepted' ? getMatchBetween(meId, otherId)?.id ?? null : null,
  };
}

router.post('/requests', requireAuth, (req, res) => {
  const me = getUserById(req.userId);
  if (!me?.onboarded) return res.status(400).json({ error: 'Complete your profile first' });
  const listing = getListing(Number(req.body?.listingId));
  const owner = listing && getUserById(listing.userId);
  if (!listing || !owner || owner.id === me.id || listing.status !== 'active' || !owner.onboarded || owner.suspended
      || isBlockedEitherWay(me.id, owner.id) || !compatibility(me, owner).eligible) {
    return res.status(404).json({ error: 'Listing not found' });
  }
  const raw = req.body?.note;
  if (raw != null && typeof raw !== 'string') return res.status(400).json({ error: 'Note must be text' });
  const note = stripControl(raw ?? '').replace(/[ \t]+/g, ' ').trim();
  if (note.length > MAX_REQUEST_NOTE) return res.status(400).json({ error: `Keep the note under ${MAX_REQUEST_NOTE} characters` });

  const rel = relationBetween(me.id, owner.id);
  if (rel.status === 'connected') return res.status(409).json({ error: "You're already connected. Open Messages to chat.", matchId: rel.matchId });
  if (rel.status === 'requested') return res.status(409).json({ error: 'You already sent a request. Wait for their answer.' });
  if (rel.status === 'incoming') return res.status(409).json({ error: 'They already sent you a request. Answer it in Requests.', requestId: rel.requestId });
  if (rel.status === 'declined') return res.status(409).json({ error: 'They declined your last request. You can try again after 30 days.' });
  if (!limits.request.consume(String(me.id))) return res.status(429).json(TOO_MANY);

  const info = db.prepare('INSERT INTO requests (from_id, to_id, listing_id, note) VALUES (?, ?, ?, ?)')
    .run(me.id, owner.id, listing.id, note || null);
  const row = db.prepare('SELECT * FROM requests WHERE id = ?').get(Number(info.lastInsertRowid));
  emitToUser(req, owner.id, 'request:new', requestDto(row, owner.id));
  res.status(201).json({ request: requestDto(row, me.id) });
});

router.get('/requests', requireAuth, (req, res) => {
  const me = req.userId;
  // Pending first, then the last 30 days of answered ones, newest first.
  const rows = db.prepare(`
    SELECT r.* FROM requests r
    JOIN users u ON u.id = CASE WHEN r.from_id = ? THEN r.to_id ELSE r.from_id END
    WHERE (r.from_id = ? OR r.to_id = ?) AND u.suspended_at IS NULL
      AND r.status != 'withdrawn'
      AND (r.status = 'pending' OR r.responded_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days'))
    ORDER BY (r.status = 'pending') DESC, r.id DESC
  `).all(me, me, me);
  const all = rows.filter((r) => !isBlockedEitherWay(r.from_id, r.to_id)).map((r) => requestDto(r, me)).filter(Boolean);
  res.json({
    received: all.filter((r) => r.direction === 'received'),
    sent: all.filter((r) => r.direction === 'sent'),
    pendingReceived: all.filter((r) => r.direction === 'received' && r.status === 'pending').length,
  });
});

function ownPending(req, res, side) {
  const row = db.prepare('SELECT * FROM requests WHERE id = ?').get(Number(req.params.id));
  const mine = row && (side === 'to' ? row.to_id : row.from_id) === req.userId;
  if (!mine) { res.status(404).json({ error: 'Request not found' }); return null; }
  if (row.status !== 'pending') { res.status(409).json({ error: 'This request has already been answered' }); return null; }
  if (isBlockedEitherWay(row.from_id, row.to_id)) { res.status(404).json({ error: 'Request not found' }); return null; }
  return row;
}

router.post('/requests/:id/accept', requireAuth, (req, res) => {
  const row = ownPending(req, res, 'to');
  if (!row) return;
  const sender = getUserById(row.from_id);
  if (!sender || sender.suspended) return res.status(404).json({ error: 'Request not found' });
  const matchId = transaction(() => {
    db.prepare("UPDATE requests SET status = 'accepted', responded_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(row.id);
    const [a, b] = row.from_id < row.to_id ? [row.from_id, row.to_id] : [row.to_id, row.from_id];
    db.prepare('INSERT OR IGNORE INTO matches (user_a, user_b) VALUES (?, ?)').run(a, b);
    const match = getMatchBetween(a, b);
    // The note becomes the first message, so the conversation starts where the request left off.
    if (row.note) db.prepare('INSERT INTO messages (match_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)').run(match.id, row.from_id, row.note, row.created_at);
    return match.id;
  });
  const me = getUserById(req.userId);
  emitToUser(req, sender.id, 'request:updated', { id: row.id, status: 'accepted', matchId });
  emitToUser(req, sender.id, 'match:new', { matchId, user: publicUser(me, sender.id), score: compatibility(sender, me).score });
  res.json({ ok: true, matchId });
});

router.post('/requests/:id/decline', requireAuth, (req, res) => {
  const row = ownPending(req, res, 'to');
  if (!row) return;
  db.prepare("UPDATE requests SET status = 'declined', responded_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(row.id);
  emitToUser(req, row.from_id, 'request:updated', { id: row.id, status: 'declined' });
  res.json({ ok: true });
});

router.post('/requests/:id/withdraw', requireAuth, (req, res) => {
  const row = ownPending(req, res, 'from');
  if (!row) return;
  db.prepare("UPDATE requests SET status = 'withdrawn', responded_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").run(row.id);
  emitToUser(req, row.to_id, 'request:updated', { id: row.id, status: 'withdrawn' });
  res.json({ ok: true });
});

export default router;
