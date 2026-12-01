import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from './Icon.jsx';

// Same list the server sends in /api/meta, used only if meta hasn't got it (e.g. an older server).
const FALLBACK_REASONS = [
  { id: 'fake_profile', label: 'Fake profile or pretending to be someone else' },
  { id: 'scam', label: 'Asking for money, deposits or personal details' },
  { id: 'harassment', label: 'Harassment, threats or bullying' },
  { id: 'inappropriate', label: 'Inappropriate photos or messages' },
  { id: 'discrimination', label: 'Hate or discrimination' },
  { id: 'underage', label: 'Seems to be under 18' },
  { id: 'other', label: 'Something else' },
];
const MAX_DETAILS = 1000;

/**
 * Report someone (and optionally block them). Opened from the chat menu, the match panel and
 * another person's profile. onDone({ blocked }) runs when the person closes the success view.
 */
export default function ReportDialog({ user, matchId, onClose, onDone }) {
  const { meta } = useAuth();
  const reasons = meta?.reportReasons?.length ? meta.reportReasons : FALLBACK_REASONS;
  const first = (user.name || 'them').split(' ')[0];
  const titleId = useId();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [block, setBlock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null); // { blocked } after a successful report
  const firstControl = useRef(null);
  const doneBtn = useRef(null);

  const finish = () => (result ? onDone?.(result) : onClose());

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); finish(); } };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  });

  useEffect(() => { firstControl.current?.focus(); }, []);
  useEffect(() => { if (result) doneBtn.current?.focus(); }, [result]);

  const needsDetails = reason === 'other';
  const canSubmit = reason && (!needsDetails || details.trim().length > 0) && !busy;

  async function submit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      const body = { userId: user.id, reason, block };
      if (details.trim()) body.details = details.trim().slice(0, MAX_DETAILS);
      if (matchId) body.matchId = Number(matchId);
      const r = await api('/reports', { method: 'POST', body });
      setResult({ blocked: Boolean(r.blocked), reported: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // Blocking alone, for when nothing needs reporting.
  async function blockOnly() {
    if (!window.confirm(`Block ${first}? You won't see each other again.`)) return;
    setBusy(true);
    setError('');
    try {
      await api('/blocks', { method: 'POST', body: { userId: user.id } });
      setResult({ blocked: true, reported: false });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={finish}>
      <div
        className="modal ts-report" role="dialog" aria-modal="true" aria-labelledby={titleId}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button type="button" className="icon-btn modal-close" onClick={finish} aria-label="Close"><Icon name="x" size={18} /></button>

        {result ? (
          <div className="ts-report-done">
            <span className="ts-report-icon"><Icon name="check" size={22} /></span>
            <h2 id={titleId}>{result.reported ? 'Thanks for telling us' : `You've blocked ${first}`}</h2>
            <p className="muted">
              {result.reported
                ? `Your report has been sent. ${first} isn't told who reported them.`
                : `${first} isn't told that you blocked them.`}
            </p>
            <ul className="ts-next">
              {result.reported && <li><Icon name="shield" size={16} /><span>The people running Roomie review reports. They may warn, suspend or remove accounts that break the <Link to="/guidelines" className="link" onClick={() => onDone?.(result)}>Community Guidelines</Link>.</span></li>}
              {result.blocked
                ? <li><Icon name="ban" size={16} /><span>You've blocked {first}. They can't see your profile or message you, and any match between you is removed.</span></li>
                : <li><Icon name="ban" size={16} /><span>You can still block {first} at any time from the chat menu or their profile.</span></li>}
              <li><Icon name="alert" size={16} /><span>If you feel unsafe right now, contact local emergency services first.</span></li>
            </ul>
            <div className="ts-report-actions">
              <Link to="/safety" className="btn btn-ghost" onClick={() => onDone?.(result)}>Safety Centre</Link>
              <button ref={doneBtn} type="button" className="btn btn-primary" onClick={() => onDone?.(result)}>Done</button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="ts-report-form" noValidate>
            <header className="ts-report-head">
              <span className="ts-report-icon warn"><Icon name="flag" size={20} /></span>
              <div>
                <h2 id={titleId}>Report {first}</h2>
                <p className="muted small">Tell us what happened. {first} won't know it was you.</p>
              </div>
            </header>

            <fieldset className="ts-reasons">
              <legend className="ts-legend">What's the problem?</legend>
              {reasons.map((r, i) => (
                <label key={r.id} className={`ts-reason${reason === r.id ? ' on' : ''}`}>
                  <input
                    ref={i === 0 ? firstControl : undefined}
                    type="radio" name="report-reason" value={r.id}
                    checked={reason === r.id} onChange={() => setReason(r.id)}
                  />
                  <span>{r.label}</span>
                </label>
              ))}
            </fieldset>

            <label className="field ts-details">
              <span>
                {needsDetails ? 'What happened?' : 'Anything else we should know?'}
                <span className="muted ts-optional">{needsDetails ? ' (required)' : ' (optional)'}</span>
              </span>
              <textarea
                rows={3} maxLength={MAX_DETAILS} value={details} onChange={(e) => setDetails(e.target.value)}
                placeholder="Short and factual is best, e.g. what they asked for and when."
                required={needsDetails}
              />
              <span className="ts-count muted">{details.length}/{MAX_DETAILS}</span>
            </label>

            {matchId && (
              <p className="ts-evidence muted small">
                <Icon name="doc" size={15} />
                <span>We'll keep a copy of your recent messages with this report so it can be reviewed, even if you block them.</span>
              </p>
            )}

            <label className="ts-check">
              <input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} />
              <span>
                <b>Also block {first}</b>
                <span className="muted small">You won't see each other again, and any match and chat between you is removed.</span>
              </span>
            </label>

            {error && <p className="error-box" role="alert">{error}</p>}

            <div className="ts-report-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={!canSubmit}>
                {busy ? 'Sending…' : block ? 'Report and block' : 'Send report'}
              </button>
            </div>
            <p className="muted small ts-report-foot">
              Reports are for safety problems. If it simply isn't a fit, you can decline, hide the listing or remove the connection.
              {' '}<button type="button" className="link" disabled={busy} onClick={blockOnly}>Just block {first}</button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
