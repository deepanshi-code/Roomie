/**
 * Trust & safety constants shared by the API (/api/meta), validation and the moderation CLI.
 * Keep TERMS_VERSION in step with the client's SITE.termsVersion: it is stored on each user at
 * sign-up so we can later tell who accepted which version of the Terms.
 */
export const TERMS_VERSION = '2026-12-02';

export const REPORT_REASONS = [
  { id: 'fake_profile', label: 'Fake profile or pretending to be someone else' },
  { id: 'scam', label: 'Asking for money, deposits or personal details' },
  { id: 'harassment', label: 'Harassment, threats or bullying' },
  { id: 'inappropriate', label: 'Inappropriate photos or messages' },
  { id: 'discrimination', label: 'Hate or discrimination' },
  { id: 'underage', label: 'Seems to be under 18' },
  { id: 'other', label: 'Something else' },
];
export const REPORT_REASON_IDS = REPORT_REASONS.map((r) => r.id);
export const MAX_REPORT_DETAILS = 1000;

export const PHOTO_VISIBILITY_OPTIONS = [
  { id: 'everyone', label: 'Everyone who can see my profile' },
  { id: 'matches', label: 'Only people I am connected with' },
];
export const PHOTO_VISIBILITY_IDS = PHOTO_VISIBILITY_OPTIONS.map((o) => o.id);

/** Sent on login and on every request by a suspended account (see reports-cli --suspend). */
export const SUSPENDED_ERROR = 'This account has been suspended. Contact the people running Roomie if you think this is a mistake.';

/**
 * Control characters other than tab and newline. Rejected in report details and stripped by the
 * moderation CLI from anything a user typed, so text can't rewrite the moderator's terminal.
 */
// eslint-disable-next-line no-control-regex -- matching control characters is the point of this pattern
export const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g;
export const stripControl = (s) => String(s ?? '').replace(CONTROL_CHARS, '');
