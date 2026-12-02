import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { getToken } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from './Icon.jsx';

/** Set just before logging out after a deletion, so the landing page can say it worked. */
export const ACCOUNT_DELETED_KEY = 'roomie_account_deleted';

/** Downloads GET /api/me/export as roomie-data.json. Works before setup is finished too. */
export function useDataDownload() {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const download = useCallback(async () => {
    setExporting(true);
    setError('');
    try {
      const token = getToken();
      const res = await fetch('/api/me/export', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Download failed (${res.status})`);
      }
      const text = await res.text();
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'roomie-data.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }, []);

  return { download, exporting, error };
}

/** Logs out after a deletion and leaves a one-time note for the landing page. */
function useFinishDeletion() {
  const { logout } = useAuth();
  return useCallback(() => {
    try { sessionStorage.setItem(ACCOUNT_DELETED_KEY, '1'); } catch { /* the notice is optional */ }
    logout();
  }, [logout]);
}

/** Asks for the password and the word DELETE before closing the account for good. */
export function DeleteAccountDialog({ onClose, onDeleted }) {
  const titleId = useId();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const first = useRef(null);

  useEffect(() => { first.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose, busy]);

  const ready = password.length > 0 && confirm === 'DELETE' && !busy;

  async function submit(e) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError('');
    try {
      // Plain fetch, not api(): api() logs you out on any 401, and here a 401 only means
      // the password was wrong.
      const token = getToken();
      const res = await fetch('/api/me', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ password, confirm: 'DELETE' }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Could not delete the account (${res.status})`);
      }
      onDeleted();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={() => { if (!busy) onClose(); }}>
      <form
        className="modal ts-delete" role="dialog" aria-modal="true" aria-labelledby={titleId}
        onMouseDown={(e) => e.stopPropagation()} onSubmit={submit}
      >
        <button type="button" className="icon-btn modal-close" onClick={onClose} disabled={busy} aria-label="Close"><Icon name="x" size={18} /></button>
        <span className="ts-report-icon danger"><Icon name="alert" size={20} /></span>
        <h2 id={titleId}>Delete your account?</h2>
        <p className="muted small">This can't be undone. It permanently removes:</p>
        <ul className="ts-delete-list">
          <li>Your profile, photos and lifestyle answers</li>
          <li>Your listing, requests, connections, chats and house agreements</li>
          <li>Your email verification and the reports you filed</li>
        </ul>
        <p className="muted small">Want a copy first? Close this and use "Download my data".</p>
        <label className="field">Your password
          <input ref={first} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        <label className="field">Type DELETE to confirm
          <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="DELETE" />
        </label>
        {error && <p className="error-box" role="alert">{error}</p>}
        <div className="ts-report-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Keep my account</button>
          <button type="submit" className="btn ts-btn-danger" disabled={!ready}>{busy ? 'Deleting…' : 'Delete account'}</button>
        </div>
      </form>
    </div>
  );
}

/** "Download my data" and "Delete account" rows, as shown in Profile → Privacy & account. */
export default function AccountActions() {
  const { download, exporting, error } = useDataDownload();
  const finishDeletion = useFinishDeletion();
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <div className="pf-setting row-setting">
        <div>
          <b>Download my data</b>
          <p className="muted small">A JSON file with your profile, photo list, your listing, requests, saved listings, connections, the messages you sent, your reports and blocks.</p>
          {error && <p className="error-box" role="alert">{error}</p>}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={download} disabled={exporting}>
          <Icon name="doc" size={16} />{exporting ? 'Preparing…' : 'Download'}
        </button>
      </div>

      <div className="pf-setting row-setting ts-danger-zone">
        <div>
          <b>Delete account</b>
          <p className="muted small">Permanently removes your profile, photos, listing, requests, connections and chats. This can't be undone.</p>
        </div>
        <button type="button" className="btn btn-sm ts-btn-danger-ghost" onClick={() => setDeleting(true)}>Delete account</button>
      </div>

      {deleting && <DeleteAccountDialog onClose={() => setDeleting(false)} onDeleted={() => { setDeleting(false); finishDeletion(); }} />}
    </>
  );
}

/** Compact "Account" menu for the setup header: download your data or delete the account. */
export function AccountMenu() {
  const { download, exporting, error } = useDataDownload();
  const finishDeletion = useFinishDeletion();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const wrap = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="menu-wrap ts-account-menu" ref={wrap}>
      <button
        type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(!open)}
        aria-haspopup="menu" aria-expanded={open}
      >
        <Icon name="user" size={16} />Account
      </button>
      {open && (
        <div className="menu" role="menu">
          <button type="button" role="menuitem" onClick={download} disabled={exporting}>
            <Icon name="doc" size={18} />{exporting ? 'Preparing…' : 'Download my data'}
          </button>
          <button type="button" role="menuitem" className="danger" onClick={() => { setOpen(false); setDeleting(true); }}>
            <Icon name="alert" size={18} />Delete account
          </button>
          {error && <p className="error-box ts-menu-error" role="alert">{error}</p>}
        </div>
      )}
      {deleting && <DeleteAccountDialog onClose={() => setDeleting(false)} onDeleted={() => { setDeleting(false); finishDeletion(); }} />}
    </div>
  );
}
