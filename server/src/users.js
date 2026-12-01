import { db } from './db.js';
import { QUESTIONS } from './questions.js';

export function rowToUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    age: row.age,
    gender: row.gender,
    city: row.city,
    area: row.area,
    budgetMin: row.budget_min,
    budgetMax: row.budget_max,
    moveIn: row.move_in,
    housing: row.housing,
    genderPref: row.gender_pref,
    showGender: row.show_gender == null ? true : !!row.show_gender,
    occupation: row.occupation,
    bio: row.bio,
    interests: JSON.parse(row.interests || '[]'),
    hometown: row.hometown ?? null,
    languages: JSON.parse(row.languages || '[]'),
    workStyle: row.work_style ?? null,
    roomType: row.room_type ?? null,
    stayLength: row.stay_length ?? null,
    prompts: JSON.parse(row.prompts || '[]'),
    answers: JSON.parse(row.answers || '{}'),
    onboarded: !!row.onboarded,
    createdAt: row.created_at,
    photos: getPhotos(row.id),
    // Public badge: the type and the email's domain, never the address itself.
    verified: row.verified_type ? { type: row.verified_type, org: row.verified_org, at: row.verified_at } : null,
    verifiedEmail: row.verified_email ?? null,
    photoVisibility: row.photo_visibility || 'everyone',
    termsVersion: row.terms_version ?? null,
    termsAcceptedAt: row.terms_accepted_at ?? null,
    suspended: !!row.suspended_at,
  };
}

export function getPhotos(userId) {
  return db.prepare('SELECT id, filename FROM photos WHERE user_id = ? ORDER BY position, id')
    .all(userId)
    .map((p) => ({ id: p.id, url: `/uploads/${p.filename}` }));
}

/**
 * What `viewerId` may see of `user`. Emails, raw answers (importance, dealbreakers) and private
 * settings stay private. Every route or socket event that sends another person's profile must go
 * through this, with the viewer's id, so photo privacy can't be bypassed.
 */
export function publicUser(user, viewerId) {
  if (!user) return null;
  // eslint-disable-next-line no-unused-vars
  const {
    email, answers, verifiedEmail, showGender, photoVisibility, termsVersion, termsAcceptedAt, suspended, ...rest
  } = user;
  // Hidden gender is still used for matching (e.g. "same gender only"), but never sent to others.
  if (!showGender) rest.gender = null;
  // "Only my matches" photos: without a match (or without a known viewer) send none.
  const hide = photoVisibility === 'matches'
    && !(Number.isInteger(viewerId) && viewerId !== user.id && getMatchBetween(viewerId, user.id));
  return hide ? { ...rest, photos: [], photosHidden: true } : { ...rest, photosHidden: false };
}

export function getUserById(id) {
  return rowToUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
}

/** Everyone who can appear to others: finished setup and not suspended. */
export function getOnboardedUsers() {
  return db.prepare('SELECT * FROM users WHERE onboarded = 1 AND suspended_at IS NULL').all().map(rowToUser);
}

export function isSuspended(id) {
  return !!db.prepare('SELECT suspended_at FROM users WHERE id = ?').get(id)?.suspended_at;
}

export function isProfileComplete(u) {
  const basics = u.name && u.age && u.gender && u.city && u.housing
    && u.budgetMin != null && u.budgetMax != null;
  const answered = QUESTIONS.every((q) => Number.isInteger(u.answers?.[q.id]?.value));
  return !!(basics && answered);
}

export function isBlockedEitherWay(a, b) {
  return !!db.prepare(
    'SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)',
  ).get(a, b, b, a);
}

/**
 * Returns the match row if `userId` is part of it, else null. Ignores suspension: only for code
 * that must see every match (e.g. copying report evidence). Routes use getMatchForUser.
 */
export function getAnyMatchForUser(matchId, userId) {
  const m = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
  if (!m || (m.user_a !== userId && m.user_b !== userId)) return null;
  return { ...m, otherId: m.user_a === userId ? m.user_b : m.user_a };
}

/**
 * Returns the match row if `userId` is part of it, else null. A match with a suspended person is
 * hidden (like a block) so chat, agreement and match details are unavailable while suspended.
 */
export function getMatchForUser(matchId, userId) {
  const m = getAnyMatchForUser(matchId, userId);
  return m && !isSuspended(m.otherId) ? m : null;
}

export function getMatchBetween(a, b) {
  const [x, y] = a < b ? [a, b] : [b, a];
  return db.prepare('SELECT * FROM matches WHERE user_a = ? AND user_b = ?').get(x, y) ?? null;
}
