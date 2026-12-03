import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const SERVER_ROOT = path.resolve(__dirname, '..');
export const IS_PROD = process.env.NODE_ENV === 'production';
// In development the Vite proxy expects the API on 4100, so a stray PORT variable
// (set by many tools) is ignored. Hosting platforms set PORT in production.
export const PORT = Number(process.env.API_PORT) || (IS_PROD && Number(process.env.PORT)) || 4100;
export const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me';
export const DB_PATH = process.env.DB_PATH || path.join(SERVER_ROOT, 'data', 'roomie.db');
// The site's own address. On Render, RENDER_EXTERNAL_URL is set automatically (e.g. https://roomie.onrender.com).
export const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5180';
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(SERVER_ROOT, 'uploads');

/**
 * Express "trust proxy" setting, used so req.ip (and therefore the per-IP rate limits) is the
 * visitor's address rather than the proxy's. Unset = not applied (req.ip is the direct peer).
 * A whole number = how many proxies sit in front of the app (e.g. 1 behind one load balancer);
 * 'true' trusts every X-Forwarded-For hop (only safe if the proxy overwrites that header);
 * anything else is passed to Express as-is (e.g. 'loopback' or a subnet list).
 */
export function parseTrustProxy(value) {
  const v = String(value ?? '').trim();
  if (!v) return undefined;
  if (/^\d+$/.test(v)) return Number(v);
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
}
export const TRUST_PROXY = parseTrustProxy(process.env.TRUST_PROXY);

// Email for verification codes. Without SMTP_URL, codes are printed to the server console
// (and returned to the browser outside production) so the feature works locally.
export const SMTP_URL = process.env.SMTP_URL || '';
export const MAIL_FROM = process.env.MAIL_FROM || 'Roomie <no-reply@roomie.local>';

if (IS_PROD && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set when NODE_ENV=production');
}
