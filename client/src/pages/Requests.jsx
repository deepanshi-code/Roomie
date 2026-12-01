import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useSocketEvent } from '../context/SocketContext.jsx';
import Avatar from '../components/Avatar.jsx';
import Icon from '../components/Icon.jsx';
import VerifiedBadge from '../components/VerifiedBadge.jsx';
import { isRoom, kindLabel, personLine } from '../listing.js';
import { formatINR, timeAgo } from '../utils.js';

const STATUS_TEXT = {
  pending: 'Waiting for a reply',
  accepted: 'Accepted',
  declined: 'Declined',
};

function RequestCard({ r, onAction, busy }) {
  const first = r.user.name.split(' ')[0];
  const received = r.direction === 'received';
  return (
    <article className={`rq card${r.status !== 'pending' ? ' done' : ''}`}>
      <header className="rq-head">
        <Avatar name={r.user.name} photo={r.user.photos?.[0]?.url} size={48} />
        <div className="rq-who">
          <p className="rq-name">{personLine(r.user)} <VerifiedBadge verified={r.user.verified} compact /></p>
          <p className="muted small">{received ? 'Sent you a request' : `You sent a request`} · {timeAgo(r.createdAt)}</p>
        </div>
        <span className="rq-fit">{r.fit}% habit fit</span>
      </header>

      {r.note && <blockquote className="rq-note">{r.note}</blockquote>}

      {r.listing && (
        <Link to={`/listings/${r.listing.id}`} className="rq-listing">
          <Icon name={isRoom(r.listing) ? 'building' : 'search'} size={18} />
          <span>
            <small>{received ? `${first}'s listing` : 'About'} · {kindLabel(r.listing)}</small>
            <b>{r.listing.title}</b>
          </span>
          {r.listing.rent != null && <em>{formatINR(r.listing.rent)}/mo</em>}
          <Icon name="chevron" size={16} />
        </Link>
      )}

      <footer className="rq-actions">
        {r.status === 'pending' && received && (
          <>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => onAction(r, 'decline')}>Decline</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onAction(r, 'accept')}><Icon name="check" size={17} />Accept</button>
          </>
        )}
        {r.status === 'pending' && !received && (
          <>
            <span className="rq-status"><Icon name="clock" size={15} />{STATUS_TEXT.pending}</span>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onAction(r, 'withdraw')}>Withdraw</button>
          </>
        )}
        {r.status === 'accepted' && (
          <>
            <span className="rq-status ok"><Icon name="check" size={15} />Connected</span>
            {r.matchId && <Link className="btn btn-primary btn-sm" to={`/messages/${r.matchId}`}><Icon name="chat" size={16} />Message</Link>}
          </>
        )}
        {r.status === 'declined' && (
          <span className="rq-status">{received ? 'You declined' : 'Not this time. They declined.'}</span>
        )}
      </footer>
    </article>
  );
}

export default function Requests() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'sent' ? 'sent' : 'received';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api('/requests').then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  useSocketEvent('request:new', load);
  useSocketEvent('request:updated', load);

  async function onAction(r, action) {
    if (action === 'decline' && !window.confirm(`Decline ${r.user.name.split(' ')[0]}'s request? They won't be able to send another for 30 days.`)) return;
    setBusy(true);
    setError('');
    try {
      const res = await api(`/requests/${r.id}/${action}`, { method: 'POST' });
      window.dispatchEvent(new Event('roomie:requests-changed')); // refresh the badge in the top bar
      if (action === 'accept' && res.matchId) { navigate(`/messages/${res.matchId}`); return; }
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <div className="center-pad">{error ? <p className="error-box">{error}</p> : <div className="spinner" />}</div>;
  const list = tab === 'sent' ? data.sent : data.received;

  return (
    <div className="rqs">
      <header className="rqs-head">
        <h1>Requests</h1>
        <p className="muted">People ask to connect with a short note. Chat opens once a request is accepted.</p>
      </header>
      <nav className="br-tabs" aria-label="Requests">
        <button type="button" className={tab === 'received' ? 'on' : ''} onClick={() => setParams({}, { replace: true })}>
          Received{data.pendingReceived > 0 && <span className="br-count">{data.pendingReceived}</span>}
        </button>
        <button type="button" className={tab === 'sent' ? 'on' : ''} onClick={() => setParams({ tab: 'sent' }, { replace: true })}>Sent</button>
      </nav>
      {error && <p className="error-box">{error}</p>}
      {list.length === 0 ? (
        <div className="card br-empty">
          <span className="br-empty-icon"><Icon name="inbox" size={26} /></span>
          <h2>{tab === 'sent' ? 'No requests sent yet' : 'No requests yet'}</h2>
          <p className="muted">{tab === 'sent' ? 'Open a listing and send a request with a short note.' : 'When someone wants to connect about your listing, it shows up here.'}</p>
          <Link className="btn btn-primary" to={tab === 'sent' ? '/browse' : '/listing'}>{tab === 'sent' ? 'Browse listings' : 'Improve your listing'}</Link>
        </div>
      ) : (
        <div className="rq-list">{list.map((r) => <RequestCard key={r.id} r={r} onAction={onAction} busy={busy} />)}</div>
      )}
    </div>
  );
}
