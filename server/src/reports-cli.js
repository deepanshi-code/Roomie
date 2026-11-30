/**
 * Moderation queue (there is no admin UI yet).
 *
 *   npm run reports                      list open reports, oldest first, with copied messages
 *   npm run reports -- --close 12        mark report 12 as closed once it has been handled
 *   npm run reports -- --suspend 34      suspend user 34 (can't log in, hidden from everyone)
 *   npm run reports -- --unsuspend 34    lift that suspension
 *
 * Reports about a deleted account keep their reason, details and copied messages but show
 * "deleted account". Everything a user typed is printed with control characters removed.
 *
 * Note: this runs as its own process, so a suspended person's already-open live connection is
 * not cut immediately; every API request they make is refused from now on, and reconnects fail.
 */
import { closeReport, formatOpenReports, suspendUser, unsuspendUser } from './moderation.js';

const args = process.argv.slice(2);

function idAfter(flag) {
  const at = args.indexOf(flag);
  if (at === -1) return undefined;
  const id = Number(args[at + 1]);
  if (!Number.isInteger(id) || id <= 0) {
    console.error(`Usage: npm run reports -- ${flag} <id>`);
    process.exit(1);
  }
  return id;
}

const closeId = idAfter('--close');
const suspendId = idAfter('--suspend');
const unsuspendId = idAfter('--unsuspend');

if (closeId !== undefined) {
  console.log(closeReport(closeId) ? `Report ${closeId} closed.` : `No open report with id ${closeId}.`);
} else if (suspendId !== undefined) {
  const r = suspendUser(suspendId);
  console.log({
    suspended: `User ${suspendId} suspended.`,
    already: `User ${suspendId} is already suspended.`,
    missing: `No user with id ${suspendId}.`,
  }[r]);
} else if (unsuspendId !== undefined) {
  const r = unsuspendUser(unsuspendId);
  console.log({
    unsuspended: `User ${unsuspendId} is no longer suspended.`,
    not_suspended: `User ${unsuspendId} is not suspended.`,
    missing: `No user with id ${unsuspendId}.`,
  }[r]);
} else {
  console.log(formatOpenReports());
}
