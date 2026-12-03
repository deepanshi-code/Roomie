import crypto from 'node:crypto';
import fs from 'node:fs';
import { IS_PROD } from './config.js';

/**
 * Browser security headers for every response (API, uploads and the built React app).
 *
 * - Content-Security-Policy: the page may only run scripts that come from this site, plus the small
 *   inline theme script in index.html, allowed by its SHA-256 hash (so no 'unsafe-inline' scripts).
 *   If an attacker ever got text rendered as HTML, injected <script> tags would not run. Styles
 *   allow 'unsafe-inline' because React's style={...} props and Vite's CSS injection in dev need it;
 *   injected CSS is much less dangerous than injected script. Fonts come from Google Fonts.
 * - frame-ancestors 'none' + X-Frame-Options: other sites can't embed Roomie in a frame
 *   (stops clickjacking, e.g. tricking someone into pressing "Accept" or "Delete account").
 * - Referrer-Policy: links to other sites don't leak which listing or chat you were on.
 * - Permissions-Policy: the app never needs camera, microphone or location, so they are switched off.
 * - Strict-Transport-Security (production only): browsers use HTTPS only for a year. Not sent in
 *   development because localhost runs over plain HTTP.
 */

/** SHA-256 hashes (CSP format) of the inline <script> blocks in an HTML document. */
export function inlineScriptHashes(html) {
  const hashes = [];
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    // Browsers turn CRLF / CR line endings into LF before hashing (HTML parsing rules), and the
    // file may have Windows line endings after a git checkout, so hash the normalised text.
    const body = m[1].replace(/\r\n?/g, '\n');
    if (!body.trim()) continue;
    hashes.push(`'sha256-${crypto.createHash('sha256').update(body, 'utf8').digest('base64')}'`);
  }
  return hashes;
}

export function buildCsp(scriptHashes = []) {
  return [
    "default-src 'self'",
    `script-src 'self' ${scriptHashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** Express middleware. `indexHtmlPath` is the built index.html, if there is one. */
export function securityHeaders(indexHtmlPath) {
  let hashes = [];
  if (indexHtmlPath && fs.existsSync(indexHtmlPath)) {
    hashes = inlineScriptHashes(fs.readFileSync(indexHtmlPath, 'utf8'));
  }
  const csp = buildCsp(hashes);
  return (req, res, next) => {
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (IS_PROD) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  };
}
