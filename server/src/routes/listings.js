import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import { UPLOAD_DIR } from '../config.js';
import { compatibility } from '../matching.js';
import { stripControl } from '../policy.js';
import {
  AMENITIES, FLAT_TYPES, FURNISHING, HOUSEHOLDS, LISTING_KINDS, MAX_DESCRIPTION, MAX_LISTING_PHOTOS,
} from '../listingOptions.js';
import { ensureListing, getListing, getListingByUser, relationBetween } from '../listings.js';
import { getMatchBetween, getUserById, isBlockedEitherWay, publicUser } from '../users.js';
import { receive, sniffImage } from './photos.js';

const router = Router();
const ids = (list) => list.map((x) => x.id);
const isSaved = (userId, listingId) => !!db.prepare('SELECT 1 FROM saved_listings WHERE user_id = ? AND listing_id = ?').get(userId, listingId);

/** Short summary of the fit, for listing cards. The full comparison lives on the listing page. */
const fitSummary = (c) => ({
  score: c.score,
  agree: c.strengths.map((s) => s.question),
  talk: c.conflicts.map((s) => s.question),
});

/**
 * Can `me` see this listing? Same rule as profiles: the viewer must have finished setup, the owner
 * must be active and not blocked either way, and either they are already connected or the two of
 * them could live together (same city, budgets overlap, gender preferences allow it, no dealbreaker).
 */
function visibleListing(me, listingId) {
  const listing = getListing(listingId);
  if (!listing || !me?.onboarded) return null;
  if (listing.userId === me.id) return { listing, owner: me, own: true };
  const owner = getUserById(listing.userId);
  if (!owner?.onboarded || owner.suspended || isBlockedEitherWay(me.id, owner.id)) return null;
  const connected = !!getMatchBetween(me.id, owner.id);
  if (listing.status !== 'active' && !connected) return null;
  const comp = compatibility(me, owner);
  if (!connected && !comp.eligible) return null;
  return { listing, owner, comp, own: false };
}

const card = (me, listing, owner, comp) => ({
  listing: { ...listing, description: listing.description.slice(0, 180) },
  owner: publicUser(owner, me.id),
  fit: fitSummary(comp),
  saved: isSaved(me.id, listing.id),
  relation: relationBetween(me.id, owner.id),
});

/* -------------------------------- Browse --------------------------------- */

/**
 * Listings the current member could act on, with filters. O(N) over active listings: fine for a
 * prototype; see README "Scaling".
 * Query: kind=room|seeking, maxRent, roomType=private|shared, household, verifiedOnly=1,
 *        availableBy=YYYY-MM-DD, sort=fit|newest|rent
 */
router.get('/listings', requireAuth, (req, res) => {
  const me = getUserById(req.userId);
  if (!me?.onboarded) return res.status(400).json({ error: 'Complete your profile first' });
  const q = req.query;
  const maxRent = Number(q.maxRent) > 0 ? Number(q.maxRent) : null;
  const availableBy = /^\d{4}-\d{2}-\d{2}$/.test(q.availableBy ?? '') ? q.availableBy : null;

  const hidden = new Set(db.prepare('SELECT listing_id FROM hidden_listings WHERE user_id = ?').all(me.id).map((r) => r.listing_id));
  const rows = db.prepare(`
    SELECT l.id, l.user_id FROM listings l JOIN users u ON u.id = l.user_id
    WHERE l.status = 'active' AND u.onboarded = 1 AND u.suspended_at IS NULL AND l.user_id != ?
  `).all(me.id);

  const results = [];
  for (const { id, user_id: ownerId } of rows) {
    if (hidden.has(id) || isBlockedEitherWay(me.id, ownerId)) continue;
    const owner = getUserById(ownerId);
    const comp = compatibility(me, owner);
    if (!comp.eligible) continue;
    const listing = getListing(id);
    if (q.kind && listing.kind !== q.kind) continue;
    if (maxRent && listing.kind === 'room' && listing.rent && listing.rent > maxRent) continue;
    if (maxRent && listing.kind === 'seeking' && owner.budgetMin > maxRent) continue;
    if (q.roomType && listing.roomType && listing.roomType !== q.roomType) continue;
    if (q.household && listing.household && listing.household !== q.household) continue;
    if (q.verifiedOnly === '1' && !owner.verified) continue;
    if (availableBy && listing.availableFrom && listing.availableFrom > availableBy) continue;
    results.push(card(me, listing, owner, comp));
  }

  const sort = q.sort === 'newest' ? (a, b) => b.listing.createdAt.localeCompare(a.listing.createdAt)
    : q.sort === 'rent' ? (a, b) => (a.listing.rent ?? a.owner.budgetMin ?? 0) - (b.listing.rent ?? b.owner.budgetMin ?? 0)
      : (a, b) => b.fit.score - a.fit.score;
  results.sort(sort);
  res.json({ results: results.slice(0, 60), total: results.length });
});

router.get('/listings/:id', requireAuth, (req, res) => {
  const me = getUserById(req.userId);
  const v = visibleListing(me, Number(req.params.id));
  if (!v) return res.status(404).json({ error: 'Listing not found' });
  if (v.own) return res.json({ listing: v.listing, owner: me, own: true });
  res.json({
    listing: v.listing,
    owner: publicUser(v.owner, me.id),
    compatibility: compatibility(me, v.owner),
    relation: relationBetween(me.id, v.owner.id),
    saved: isSaved(me.id, v.listing.id),
    own: false,
  });
});

/* ------------------------------ Save / hide ------------------------------ */

router.post('/listings/:id/save', requireAuth, (req, res) => {
  const me = getUserById(req.userId);
  const v = visibleListing(me, Number(req.params.id));
  if (!v || v.own) return res.status(404).json({ error: 'Listing not found' });
  db.prepare('INSERT OR IGNORE INTO saved_listings (user_id, listing_id) VALUES (?, ?)').run(me.id, v.listing.id);
  res.json({ saved: true });
});

router.delete('/listings/:id/save', requireAuth, (req, res) => {
  db.prepare('DELETE FROM saved_listings WHERE user_id = ? AND listing_id = ?').run(req.userId, Number(req.params.id));
  res.json({ saved: false });
});

router.get('/saved', requireAuth, (req, res) => {
  const me = getUserById(req.userId);
  const ids2 = db.prepare('SELECT listing_id FROM saved_listings WHERE user_id = ? ORDER BY created_at DESC').all(me.id);
  const results = [];
  for (const { listing_id: id } of ids2) {
    const v = visibleListing(me, id);
    if (v && !v.own) results.push(card(me, v.listing, v.owner, v.comp ?? compatibility(me, v.owner)));
  }
  res.json({ results });
});

/** "Not for me": the listing disappears from this person's Browse. Nobody is told. */
router.post('/listings/:id/hide', requireAuth, (req, res) => {
  const me = getUserById(req.userId);
  const v = visibleListing(me, Number(req.params.id));
  if (!v || v.own) return res.status(404).json({ error: 'Listing not found' });
  db.prepare('INSERT OR IGNORE INTO hidden_listings (user_id, listing_id) VALUES (?, ?)').run(me.id, v.listing.id);
  db.prepare('DELETE FROM saved_listings WHERE user_id = ? AND listing_id = ?').run(me.id, v.listing.id);
  res.json({ hidden: true });
});

/* ------------------------------ My listing ------------------------------- */

router.get('/me/listing', requireAuth, (req, res) => {
  const me = getUserById(req.userId);
  if (!me?.onboarded) return res.status(400).json({ error: 'Complete your profile first' });
  res.json({ listing: ensureListing(me) });
});

/** Validates a partial listing update. Returns { data, errors } with database column names. */
function validateListing(body = {}) {
  const errors = [];
  const data = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);
  const text = (k, label, max, min = 0) => {
    if (!has(k)) return;
    const v = typeof body[k] === 'string' ? stripControl(body[k]).trim() : '';
    if (v.length < min) errors.push(`${label} is required`);
    else if (v.length > max) errors.push(`${label} must be at most ${max} characters`);
    else data[k] = v;
  };
  const money = (k, label) => {
    if (!has(k)) return;
    if (body[k] === null || body[k] === '') { data[k] = null; return; }
    const n = Number(body[k]);
    if (!Number.isInteger(n) || n < 0 || n > 500000) errors.push(`${label} must be a whole number of rupees`);
    else data[k] = n;
  };
  const choice = (k, label, list) => {
    if (!has(k)) return;
    if (body[k] === null || body[k] === '') { data[k] = null; return; }
    if (!ids(list).includes(body[k])) errors.push(`${label} is not valid`);
    else data[k] = body[k];
  };

  if (has('kind') && !ids(LISTING_KINDS).includes(body.kind)) errors.push('Choose what you are listing');
  else if (has('kind')) data.kind = body.kind;
  text('title', 'Title', 80, 4);
  text('description', 'Description', MAX_DESCRIPTION);
  money('rent', 'Rent');
  money('deposit', 'Deposit');
  choice('flatType', 'Flat type', FLAT_TYPES);
  choice('furnishing', 'Furnishing', FURNISHING);
  choice('household', 'Household', HOUSEHOLDS);
  choice('roomType', 'Room type', [{ id: 'private' }, { id: 'shared' }]);
  if (has('flatmates')) {
    const n = Number(body.flatmates);
    if (body.flatmates === null || body.flatmates === '') data.flatmates = null;
    else if (!Number.isInteger(n) || n < 0 || n > 12) errors.push('Flatmates must be between 0 and 12');
    else data.flatmates = n;
  }
  if (has('availableFrom')) {
    if (body.availableFrom === null || body.availableFrom === '') data.availableFrom = null;
    else if (/^\d{4}-\d{2}-\d{2}$/.test(body.availableFrom)) data.availableFrom = body.availableFrom;
    else errors.push('Available from must be a date');
  }
  if (has('amenities')) {
    if (!Array.isArray(body.amenities)) errors.push('Amenities are invalid');
    else data.amenities = [...new Set(body.amenities.filter((a) => ids(AMENITIES).includes(a)))];
  }
  if (has('status')) {
    if (!['active', 'paused'].includes(body.status)) errors.push('Status must be active or paused');
    else data.status = body.status;
  }
  return { data, errors };
}

const COLUMN = {
  kind: 'kind', title: 'title', description: 'description', rent: 'rent', deposit: 'deposit', flatType: 'flat_type',
  furnishing: 'furnishing', household: 'household', flatmates: 'flatmates', roomType: 'room_type',
  availableFrom: 'available_from', amenities: 'amenities', status: 'status',
};

router.put('/me/listing', requireAuth, (req, res) => {
  const me = getUserById(req.userId);
  if (!me?.onboarded) return res.status(400).json({ error: 'Complete your profile first' });
  const listing = ensureListing(me);
  const { data, errors } = validateListing(req.body);
  if (errors.length) return res.status(400).json({ error: errors[0], errors });
  // A room can only be live with a rent, so nobody sees a room without a price.
  const kind = data.kind ?? listing.kind;
  const rent = 'rent' in data ? data.rent : listing.rent;
  const status = data.status ?? listing.status;
  if (kind === 'room' && status === 'active' && rent == null) {
    return res.status(400).json({ error: 'Add the monthly rent before your room listing can go live' });
  }
  const entries = Object.entries(data);
  if (entries.length) {
    const sets = entries.map(([k]) => `${COLUMN[k]} = ?`);
    const values = entries.map(([k, v]) => (k === 'amenities' ? JSON.stringify(v) : v));
    db.prepare(`UPDATE listings SET ${sets.join(', ')}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`)
      .run(...values, listing.id);
  }
  res.json({ listing: getListing(listing.id) });
});

router.post('/me/listing/photos', requireAuth, receive, (req, res) => {
  const me = getUserById(req.userId);
  if (!me?.onboarded) return res.status(400).json({ error: 'Complete your profile first' });
  const listing = ensureListing(me);
  if (!req.file) return res.status(400).json({ error: 'Choose a photo to upload' });
  const ext = sniffImage(req.file.buffer);
  if (!ext) return res.status(400).json({ error: 'Only JPEG, PNG or WebP images are allowed' });
  const { n, maxPos } = db.prepare('SELECT COUNT(*) AS n, MAX(position) AS maxPos FROM listing_photos WHERE listing_id = ?').get(listing.id);
  if (n >= MAX_LISTING_PHOTOS) return res.status(400).json({ error: `You can add up to ${MAX_LISTING_PHOTOS} photos of the place.` });
  const filename = `${randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), req.file.buffer);
  db.prepare('INSERT INTO listing_photos (listing_id, filename, position) VALUES (?, ?, ?)').run(listing.id, filename, (maxPos ?? -1) + 1);
  res.status(201).json({ listing: getListing(listing.id) });
});

router.delete('/me/listing/photos/:id', requireAuth, (req, res) => {
  const listing = getListingByUser(req.userId);
  const photo = listing && db.prepare('SELECT * FROM listing_photos WHERE id = ? AND listing_id = ?').get(Number(req.params.id), listing.id);
  if (!photo) return res.status(404).json({ error: 'Photo not found' });
  db.prepare('DELETE FROM listing_photos WHERE id = ?').run(photo.id);
  fs.rmSync(path.join(UPLOAD_DIR, photo.filename), { force: true });
  res.json({ listing: getListing(listing.id) });
});

export default router;
