import { db, transaction } from './db.js';
import { emitToUser } from './auth.js';
import { onMatchEnded } from './photoFiles.js';
import { getMatchBetween } from './users.js';

/**
 * Block `blockedId` for `blockerId`: records the block, removes any match between them (its chat
 * and agreement go with it via ON DELETE CASCADE), revokes old photo links of a "matches only"
 * side, and tells BOTH people live that the match is gone (so the blocker's other tabs and inbox
 * update too). Shared by POST /api/blocks and "report and block" so both behave identically.
 */
export function blockUser(req, blockerId, blockedId) {
  const match = getMatchBetween(blockerId, blockedId);
  transaction(() => {
    db.prepare('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?, ?)').run(blockerId, blockedId);
    if (match) db.prepare('DELETE FROM matches WHERE id = ?').run(match.id);
  });
  if (match) {
    onMatchEnded(blockerId, blockedId);
    emitMatchRemoved(req, match.id, blockerId, blockedId);
  }
}

/** Tell both people that a match is gone. */
export function emitMatchRemoved(req, matchId, a, b) {
  for (const id of [a, b]) emitToUser(req, id, 'match:removed', { matchId });
}
