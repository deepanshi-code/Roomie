import { Router } from 'express';
import { db, transaction } from '../db.js';
import { requireAuth } from '../auth.js';
import { blockUser } from '../blocking.js';
import { CONTROL_CHARS, MAX_REPORT_DETAILS, REPORT_REASON_IDS } from '../policy.js';
import { limits, TOO_MANY } from '../rateLimit.js';
import { getAnyMatchForUser, getUserById } from '../users.js';

/** How many of the pair's most recent messages are copied into a report as evidence. */
export const EVIDENCE_MESSAGES = 50;

const router = Router();

/**
 * Report another user, optionally blocking them in the same step.
 * There is no admin UI: open reports are reviewed with `npm run reports` (src/reports-cli.js).
 * Reporting is allowed even after a block or unmatch, since that is often when people report.
 *
 * Evidence: if the report names this pair's match, the last EVIDENCE_MESSAGES messages (from both
 * people) are copied into report_evidence BEFORE any block, because blocking deletes the match and
 * its chat. The copy belongs to the report (see db.js for what happens on account deletion).
 */
router.post('/reports', requireAuth, (req, res) => {
  const me = req.userId;
  const body = req.body ?? {};
  const reportedId = body.userId;
  if (!Number.isInteger(reportedId) || reportedId <= 0) return res.status(400).json({ error: 'Invalid user' });
  if (reportedId === me) return res.status(400).json({ error: "You can't report yourself" });
  if (!REPORT_REASON_IDS.includes(body.reason)) return res.status(400).json({ error: 'Choose a reason for the report' });

  let details = null;
  if (body.details != null) {
    if (typeof body.details !== 'string') return res.status(400).json({ error: 'Details must be text' });
    // Tabs and newlines are fine; other control characters (which can hide text or rewrite a
    // terminal) are not. Windows line endings are normalised first.
    const normalised = body.details.replace(/\r\n/g, '\n');
    // CONTROL_CHARS leaves out \t and \n. Not /g here: a global regex keeps state between test() calls.
    if (new RegExp(CONTROL_CHARS.source).test(normalised)) {
      return res.status(400).json({ error: 'Details contain characters that are not allowed' });
    }
    details = normalised.trim() || null;
    if (details && details.length > MAX_REPORT_DETAILS) {
      return res.status(400).json({ error: `Details must be at most ${MAX_REPORT_DETAILS} characters` });
    }
  }
  if (body.reason === 'other' && !details) return res.status(400).json({ error: 'Please tell us what happened' });

  if (body.matchId != null && (!Number.isInteger(body.matchId) || body.matchId <= 0)) {
    return res.status(400).json({ error: 'Invalid match' });
  }
  if (body.block != null && typeof body.block !== 'boolean') return res.status(400).json({ error: 'Block must be true or false' });

  if (!getUserById(reportedId)) return res.status(404).json({ error: 'User not found' });

  const open = db.prepare("SELECT 1 FROM reports WHERE reporter_id = ? AND reported_id = ? AND status = 'open'").get(me, reportedId);
  if (open) return res.status(409).json({ error: "You've already reported this person. We'll look at your earlier report." });

  if (limits.report.isLimited(String(me))) return res.status(429).json(TOO_MANY);

  // Only keep the match id if it really is this pair's match; a stale or foreign id is dropped
  // rather than rejected, so a report never fails because the match was just removed.
  // getAnyMatchForUser: evidence is copied even if the reported person is currently suspended.
  const match = body.matchId != null ? getAnyMatchForUser(body.matchId, me) : null;
  const matchId = match && match.otherId === reportedId ? match.id : null;

  transaction(() => {
    const info = db.prepare('INSERT INTO reports (reporter_id, reported_id, match_id, reason, details) VALUES (?, ?, ?, ?, ?)')
      .run(me, reportedId, matchId, body.reason, details);
    if (matchId) {
      db.prepare(`
        INSERT INTO report_evidence (report_id, sender_id, body, created_at)
        SELECT ?, sender_id, body, created_at FROM (
          SELECT * FROM messages WHERE match_id = ? ORDER BY id DESC LIMIT ?
        ) ORDER BY id ASC
      `).run(Number(info.lastInsertRowid), matchId, EVIDENCE_MESSAGES);
    }
  });
  limits.report.hit(String(me));

  const blocked = body.block === true;
  if (blocked) blockUser(req, me, reportedId);
  res.status(201).json({ ok: true, blocked });
});

export default router;
