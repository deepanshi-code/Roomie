import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { UPLOAD_DIR } from './config.js';
import { db } from './db.js';

/**
 * Give every photo of `userId` a new random filename, so links handed out earlier stop working
 * (/uploads/<old name> then 404s). Used to make "Only people I have matched with" honest:
 *   - when the user switches to that setting (strangers may have seen the old links), and
 *   - when one of their matches ends (unmatch, block, report-and-block, the other side's account
 *     deletion), since that person no longer counts as a match.
 * Browsers that already loaded a photo may still have it cached (Cache-Control: private,
 * max-age=3600), which the setting's help text tells the user.
 *
 * A photo whose file is missing on disk keeps its row unchanged. Returns how many were renamed.
 */
export function rotatePhotoFiles(userId) {
  const rows = db.prepare('SELECT id, filename FROM photos WHERE user_id = ?').all(userId);
  const update = db.prepare('UPDATE photos SET filename = ? WHERE id = ?');
  let renamed = 0;
  for (const p of rows) {
    const ext = path.extname(p.filename) || '.jpg';
    const next = `${randomUUID()}${ext}`;
    try {
      fs.renameSync(path.join(UPLOAD_DIR, path.basename(p.filename)), path.join(UPLOAD_DIR, next));
    } catch (err) {
      if (err.code === 'ENOENT') continue;
      throw err;
    }
    update.run(next, p.id);
    renamed += 1;
  }
  return renamed;
}

/** Rotate only if the user's photos are limited to matches (otherwise the links are public anyway). */
export function rotateIfMatchesOnly(userId) {
  const row = db.prepare('SELECT photo_visibility FROM users WHERE id = ?').get(userId);
  return row?.photo_visibility === 'matches' ? rotatePhotoFiles(userId) : 0;
}

/** A match between a and b just ended: revoke old photo links for whichever side is matches-only. */
export function onMatchEnded(a, b) {
  rotateIfMatchesOnly(a);
  rotateIfMatchesOnly(b);
}
