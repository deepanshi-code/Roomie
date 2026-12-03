import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from './Icon.jsx';

/**
 * Shown when the Terms / Privacy Policy changed after this member last accepted them.
 * Sign-up records the version accepted; this asks existing members to review and accept the new one.
 */
export default function TermsBanner() {
  const { user, setUser, meta } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const current = meta?.termsVersion;
  if (!user || !current || user.termsVersion === current) return null;

  async function accept() {
    setBusy(true);
    setError('');
    try {
      const { user: updated } = await api('/me/accept-terms', { method: 'POST', body: { version: current } });
      setUser(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="terms-banner" role="region" aria-label="Updated terms">
      <Icon name="doc" size={18} />
      <p>
        We updated the <Link className="link" to="/terms">Terms of Use</Link> and{' '}
        <Link className="link" to="/privacy">Privacy Policy</Link> to cover listings and requests. Please review them.
        {error && <span className="terms-banner-error"> {error}</span>}
      </p>
      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={accept}>I accept</button>
    </div>
  );
}
