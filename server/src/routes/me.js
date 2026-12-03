import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { ensureListing, getListingByUser } from '../listings.js';
import bcrypt from 'bcryptjs';
import { db, transaction } from '../db.js';
import { emitToUser, requireAuth, wrap } from '../auth.js';
import { UPLOAD_DIR } from '../config.js';
import { rotateIfMatchesOnly, rotatePhotoFiles } from '../photoFiles.js';
import { limits, TOO_MANY } from '../rateLimit.js';
import { getUserById, isProfileComplete } from '../users.js';
import { validateProfileUpdate } from '../validation.js';
import { TERMS_VERSION } from '../policy.js';

const router = Router();

const COLUMN = {
  name: 'name', age: 'age', gender: 'gender', city: 'city', area: 'area',
  budgetMin: 'budget_min', budgetMax: 'budget_max', moveIn: 'move_in',
  housing: 'housing', genderPref: 'gender_pref', occupation: 'occupation', bio: 'bio',
  interests: 'interests', answers: 'answers', hometown: 'hometown', languages: 'languages', workStyle: 'work_style', roomType: 'room_type', stayLength: 'stay_length', prompts: 'prompts', showGender: 'show_gender',
  photoVisibility: 'photo_visibility',
};

router.get('/', requireAuth, (req, res) => {
  const user = getUserById(req.userId);
  if (!user) return res.status(401).json({ error: 'Please log in again' });
  res.json({ user });
});

// Accept the current Terms and Privacy Policy after they change. The client sends the version it
// showed, so an old open tab can't accept a newer version the person never saw.
router.post('/accept-terms', requireAuth, (req, res) => {
  if (req.body?.version !== TERMS_VERSION) {
    return res.status(409).json({ error: 'The terms changed again. Reload the page to see the latest version.', termsVersion: TERMS_VERSION });
  }
  db.prepare('UPDATE users SET terms_version = ?, terms_accepted_at = ? WHERE id = ?').run(TERMS_VERSION, new Date().toISOString(), req.userId);
  res.json({ user: getUserById(req.userId) });
});

router.put('/', requireAuth, (req, res) => {
  const current = getUserById(req.userId);
  if (!current) return res.status(401).json({ error: 'Please log in again' });

  const { data, errors } = validateProfileUpdate(req.body);
  if (errors.length) return res.status(400).json({ error: errors[0], errors });

  const merged = { ...current, ...data };
  if (merged.budgetMin != null && merged.budgetMax != null && merged.budgetMin > merged.budgetMax) {
    return res.status(400).json({ error: 'Minimum budget cannot be more than maximum budget' });
  }

  const sets = [];
  const values = [];
  for (const [key, value] of Object.entries(data)) {
    sets.push(`${COLUMN[key]} = ?`);
    values.push(['interests', 'answers', 'languages', 'prompts'].includes(key) ? JSON.stringify(value) : key === 'showGender' ? Number(value) : value);
  }
  sets.push('onboarded = ?');
  values.push(isProfileComplete(merged) ? 1 : 0);

  db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...values, req.userId);
  // Switching to "only my matches": people who aren't matches may already hold the photo links,
  // so the files get new names and the old links stop working.
  if (data.photoVisibility === 'matches' && current.photoVisibility !== 'matches') rotatePhotoFiles(req.userId);
  const updated = getUserById(req.userId);
  if (updated.onboarded) ensureListing(updated); // everyone gets a listing once set up
  res.json({ user: updated });
});

/**
 * Download everything we hold that the user created themselves. Deliberately leaves out other
 * people's data (their emails, answers, the messages they wrote): those belong to them.
 */
router.get('/export', requireAuth, (req, res) => {
  const me = req.userId;
  const profile = getUserById(me); // self DTO: never includes the password hash
  if (!profile) return res.status(401).json({ error: 'Please log in again' });

  const data = {
    exportedAt: new Date().toISOString(),
    profile,
    photos: profile.photos,
    listing: getListingByUser(me),
    requestsSent: db.prepare('SELECT to_id, listing_id, note, status, created_at FROM requests WHERE from_id = ? ORDER BY id')
      .all(me).map((r) => ({ toUserId: r.to_id, listingId: r.listing_id, note: r.note, status: r.status, createdAt: r.created_at })),
    requestsReceived: db.prepare('SELECT from_id, status, created_at FROM requests WHERE to_id = ? ORDER BY id')
      .all(me).map((r) => ({ fromUserId: r.from_id, status: r.status, createdAt: r.created_at })),
    savedListings: db.prepare('SELECT listing_id, created_at FROM saved_listings WHERE user_id = ? ORDER BY created_at')
      .all(me).map((r) => ({ listingId: r.listing_id, createdAt: r.created_at })),
    matches: db.prepare(`
      SELECT id, created_at, CASE WHEN user_a = ? THEN user_b ELSE user_a END AS other_id
      FROM matches WHERE user_a = ? OR user_b = ? ORDER BY id
    `).all(me, me, me).map((m) => ({ matchId: m.id, withUserId: m.other_id, createdAt: m.created_at })),
    messagesSent: db.prepare('SELECT match_id, body, created_at FROM messages WHERE sender_id = ? ORDER BY id')
      .all(me).map((m) => ({ matchId: m.match_id, body: m.body, createdAt: m.created_at })),
    reportsFiled: db.prepare('SELECT reason, details, created_at, status FROM reports WHERE reporter_id = ? ORDER BY id')
      .all(me).map((r) => ({ reason: r.reason, details: r.details, createdAt: r.created_at, status: r.status })),
    blocks: db.prepare('SELECT blocked_id, created_at FROM blocks WHERE blocker_id = ? ORDER BY created_at')
      .all(me).map((b) => ({ blockedId: b.blocked_id, createdAt: b.created_at })),
  };

  res.set('Cache-Control', 'no-store');
  res.attachment('roomie-data.json');
  res.send(JSON.stringify(data, null, 2));
});

/**
 * Permanently delete the account. Requires the password (a stolen token alone isn't enough) and
 * the typed word DELETE (so it can't happen by accident).
 *
 * The database cascades remove photos rows, the listing and its photos, requests, matches (with their messages and
 * agreements), blocks, pending verifications and reports this user filed (with the message copies
 * kept as their evidence). Reports ABOUT this user are kept for moderation with reported_id set to
 * NULL, together with their evidence, which can include messages this user sent (those copies get
 * sender_id NULL, so they no longer point to the deleted account).
 * Works for accounts that haven't finished setup too (only requireAuth, no onboarding check).
 */
router.delete('/', requireAuth, wrap(async (req, res) => {
  const { password, confirm } = req.body ?? {};
  if (confirm !== 'DELETE') return res.status(400).json({ error: 'Type DELETE to confirm' });
  const row = db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(req.userId);
  if (!row) return res.status(401).json({ error: 'Please log in again' });
  // Wrong passwords are limited per account, so a stolen token can't be used to guess the password.
  const limitKey = String(row.id);
  if (limits.deleteAccount.isLimited(limitKey)) return res.status(429).json(TOO_MANY);
  limits.deleteAccount.hit(limitKey); // counted before the slow check; cleared again on success
  const ok = typeof password === 'string' && password.length <= 1024 && await bcrypt.compare(password, row.password_hash);
  if (!ok) return res.status(401).json({ error: 'Password is incorrect' });
  limits.deleteAccount.reset(limitKey);

  const files = [
    ...db.prepare('SELECT filename FROM photos WHERE user_id = ?').all(row.id),
    // photos of their listed room go too
    ...db.prepare('SELECT lp.filename FROM listing_photos lp JOIN listings l ON l.id = lp.listing_id WHERE l.user_id = ?').all(row.id),
  ].map((p) => p.filename);
  const matches = db.prepare(`
    SELECT id, CASE WHEN user_a = ? THEN user_b ELSE user_a END AS other_id
    FROM matches WHERE user_a = ? OR user_b = ?
  `).all(row.id, row.id, row.id);

  // Tell former matches first, while we still know who they are, so their inbox updates live.
  for (const m of matches) emitToUser(req, m.other_id, 'match:removed', { matchId: m.id });

  transaction(() => {
    // Evidence copies this user's messages in reports about them stay with the report, but no
    // longer point to the account (the id could otherwise be reused or linked back).
    db.prepare('UPDATE report_evidence SET sender_id = NULL WHERE sender_id = ?').run(row.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(row.id);
  });
  // Those matches are gone, so revoke old photo links of any former match whose photos are
  // "only my matches" (this account could otherwise keep using links it already had).
  for (const m of matches) rotateIfMatchesOnly(m.other_id);
  // Filenames are server-generated UUIDs, so path.basename is only a belt-and-braces guard.
  for (const f of files) fs.rmSync(path.join(UPLOAD_DIR, path.basename(f)), { force: true });

  // Disconnect any open sockets of the deleted account.
  req.app.get('io')?.in(`user:${row.id}`).disconnectSockets(true);
  res.json({ ok: true });
}));

export default router;
