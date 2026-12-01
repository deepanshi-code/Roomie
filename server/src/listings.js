import { db } from './db.js';
import { getMatchBetween } from './users.js';

/** Room photos for a listing, in order. These are photos of the place, not of the person. */
export function listingPhotos(listingId) {
  return db.prepare('SELECT id, filename FROM listing_photos WHERE listing_id = ? ORDER BY position, id')
    .all(listingId)
    .map((p) => ({ id: p.id, url: `/uploads/${p.filename}` }));
}

export function rowToListing(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    kind: row.kind,
    title: row.title,
    description: row.description ?? '',
    rent: row.rent,
    deposit: row.deposit,
    flatType: row.flat_type,
    furnishing: row.furnishing,
    household: row.household,
    flatmates: row.flatmates,
    roomType: row.room_type,
    availableFrom: row.available_from,
    amenities: JSON.parse(row.amenities || '[]'),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    photos: listingPhotos(row.id),
  };
}

export const getListing = (id) => rowToListing(db.prepare('SELECT * FROM listings WHERE id = ?').get(id));
export const getListingByUser = (userId) => rowToListing(db.prepare('SELECT * FROM listings WHERE user_id = ?').get(userId));

/** A sensible starting title, e.g. "Room in a 2 BHK in Clement Town" / "Looking for a room near Prem Nagar". */
export function defaultTitle(kind, user) {
  const place = user.area || user.city || 'the city';
  return kind === 'room' ? `Room available in ${place}` : `Looking for a room near ${place}`;
}

/**
 * Every member gets one listing once their profile is complete. People who said they already have a
 * place start with a "Room available" listing; everyone else starts as "Looking for a room". They can
 * fill in the details later. Returns the listing.
 */
export function ensureListing(user) {
  const existing = getListingByUser(user.id);
  if (existing) return existing;
  const kind = user.housing === 'have_room' ? 'room' : 'seeking';
  db.prepare(`
    INSERT INTO listings (user_id, kind, title, room_type, available_from, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    user.id, kind, defaultTitle(kind, user), user.roomType === 'shared' ? 'shared' : 'private', user.moveIn ?? null,
    kind === 'room' ? 'paused' : 'active', // a room listing goes live once it has a rent
  );
  return getListingByUser(user.id);
}

/**
 * Where two people stand with each other, from `meId`'s point of view:
 *   connected   — a request was accepted; they can chat (matchId)
 *   requested   — I sent a request that is still waiting (requestId)
 *   incoming    — they sent me a request that is waiting for my answer (requestId)
 *   declined    — they declined my last request (I can't send another for a while)
 *   none
 */
export function relationBetween(meId, otherId) {
  const match = getMatchBetween(meId, otherId);
  if (match) return { status: 'connected', matchId: match.id };
  const pending = db.prepare(`
    SELECT id, from_id FROM requests
    WHERE status = 'pending' AND ((from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?))
    ORDER BY id DESC LIMIT 1
  `).get(meId, otherId, otherId, meId);
  if (pending) return { status: pending.from_id === meId ? 'requested' : 'incoming', requestId: pending.id };
  const declined = db.prepare(`
    SELECT id FROM requests WHERE from_id = ? AND to_id = ? AND status = 'declined'
      AND responded_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')
    ORDER BY id DESC LIMIT 1
  `).get(meId, otherId);
  if (declined) return { status: 'declined' };
  return { status: 'none' };
}
