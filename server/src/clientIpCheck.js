import { TRUST_PROXY } from './config.js';

/**
 * GET /api/debug/ip: a one-off check for choosing TRUST_PROXY on a new host. Only mounted when
 * DEBUG_CLIENT_IP=1. It shows the IP the app currently uses for rate limits, and the IP it would use
 * for each possible number of proxies. Open it, find your own public IP in `ifTrustProxyWere`, set
 * TRUST_PROXY to that number, then remove DEBUG_CLIENT_IP. It only echoes the caller's own request.
 */
export function clientIpCheck(req, res) {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const chain = [...forwarded, req.socket.remoteAddress]; // client first, nearest proxy last
  const ifTrustProxyWere = {};
  for (let n = 0; n < chain.length; n += 1) ifTrustProxyWere[n] = chain[chain.length - 1 - n];
  res.json({ usedNow: req.ip, trustProxySetting: TRUST_PROXY ?? null, ifTrustProxyWere });
}
