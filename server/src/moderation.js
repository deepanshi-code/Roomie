/**
 * Moderation actions used by the CLI (src/reports-cli.js). Kept separate from the CLI so they can
 * be tested against the in-memory database.
 */
import { db } from './db.js';
import { stripControl } from './policy.js';

/** User-typed text, made safe to print in a terminal: control characters removed, one line. */
const clean = (s) => stripControl(s).replace(/\s+/g, ' ').trim();

export function closeReport(id) {
  return db.prepare("UPDATE reports SET status = 'closed' WHERE id = ? AND status = 'open'").run(id).changes > 0;
}

/**
 * Suspend an account. A suspended person can't log in (403) and their existing tokens stop
 * working; they are hidden from Discover, profiles, the public preview and other people's match
 * lists. Matches, messages and reports are kept so the suspension can be undone.
 * Returns 'suspended', 'already' or 'missing'.
 */
export function suspendUser(id) {
  const row = db.prepare('SELECT suspended_at FROM users WHERE id = ?').get(id);
  if (!row) return 'missing';
  if (row.suspended_at) return 'already';
  db.prepare('UPDATE users SET suspended_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return 'suspended';
}

/** Returns 'unsuspended', 'not_suspended' or 'missing'. */
export function unsuspendUser(id) {
  const row = db.prepare('SELECT suspended_at FROM users WHERE id = ?').get(id);
  if (!row) return 'missing';
  if (!row.suspended_at) return 'not_suspended';
  db.prepare('UPDATE users SET suspended_at = NULL WHERE id = ?').run(id);
  return 'unsuspended';
}

/** The open-reports queue as printable text (oldest first), with copied messages under each. */
export function formatOpenReports() {
  const rows = db.prepare(`
    SELECT r.id, r.created_at, r.reason, r.details, r.reporter_id, r.reported_id, r.match_id,
           u.name AS reported_name, u.suspended_at AS reported_suspended
    FROM reports r LEFT JOIN users u ON u.id = r.reported_id
    WHERE r.status = 'open' ORDER BY r.id
  `).all();
  if (!rows.length) return 'No open reports.';

  const evidence = db.prepare('SELECT sender_id, body, created_at FROM report_evidence WHERE report_id = ? ORDER BY id');
  const out = [`${rows.length} open report${rows.length === 1 ? '' : 's'}:`, ''];
  for (const r of rows) {
    const reported = r.reported_id == null
      ? 'deleted account'
      : `#${r.reported_id} ${clean(r.reported_name)}${r.reported_suspended ? ' (suspended)' : ''}`;
    out.push(`#${r.id}  ${r.created_at.slice(0, 16).replace('T', ' ')} UTC  ${clean(r.reason)}`);
    out.push(`     reporter: #${r.reporter_id}   reported: ${reported}${r.match_id ? `   match: #${r.match_id}` : ''}`);
    if (r.details) out.push(`     details: ${clean(r.details)}`);
    const msgs = evidence.all(r.id);
    if (msgs.length) {
      out.push(`     last ${msgs.length} message${msgs.length === 1 ? '' : 's'} (copied when reported):`);
      for (const m of msgs) {
        const who = m.sender_id === r.reporter_id ? 'reporter' : 'reported';
        out.push(`       ${m.created_at.slice(0, 16).replace('T', ' ')}  ${who}: ${clean(m.body)}`);
      }
    }
    out.push('');
  }
  return out.join('\n');
}
