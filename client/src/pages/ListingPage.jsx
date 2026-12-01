import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import Icon from '../components/Icon.jsx';
import ReportDialog from '../components/ReportDialog.jsx';
import ScoreRing from '../components/ScoreRing.jsx';
import VerifiedBadge from '../components/VerifiedBadge.jsx';
import { availableLine, isRoom, kindLabel, priceLine } from '../listing.js';
import { formatDate, formatINR, genderLabel, labelFor, timeAgo } from '../utils.js';

const STAY = { short: 'Under 6 months', year: 'About a year', long: 'More than a year' };

function Facts({ rows }) {
  const shown = rows.filter(([, v]) => v != null && v !== '');
  if (!shown.length) return null;
  return (
    <dl className="lp-facts">
      {shown.map(([label, value, icon]) => (
        <div key={label}><dt><Icon name={icon} size={16} />{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}

/** The request panel: what you can do next with this listing, depending on where you stand. */
function RequestPanel({ data, onChange }) {
  const { meta } = useAuth();
  const { listing, owner, relation } = data;
  const first = owner.name.split(' ')[0];
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const max = meta.maxRequestNote ?? 300;

  async function act(fn) {
    setBusy(true);
    setError('');
    try {
      await fn();
      window.dispatchEvent(new Event('roomie:requests-changed')); // refresh the badge in the top bar
      await onChange();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  const send = () => act(() => api('/requests', { method: 'POST', body: { listingId: listing.id, note } }));
  const withdraw = () => act(() => api(`/requests/${relation.requestId}/withdraw`, { method: 'POST' }));

  return (
    <div className="lp-panel card">
      <p className="lp-panel-price">{priceLine(listing, owner)}</p>
      <p className="muted small lp-panel-sub">{availableLine(listing)}{isRoom(listing) && listing.deposit ? ` · Deposit ${formatINR(listing.deposit)}` : ''}</p>

      {relation.status === 'none' && (
        <div className="lp-request">
          <label className="field">
            <span className="field-label">Introduce yourself to {first}</span>
            <textarea
              rows={4} maxLength={max} value={note} onChange={(e) => setNote(e.target.value)}
              placeholder={isRoom(listing)
                ? 'When you want to move in, what you do, and a line about your routine.'
                : 'Say if you have a room for them, or want to look for a flat together.'}
            />
            <span className="muted small lp-count">{note.length}/{max}</span>
          </label>
          <button type="button" className="btn btn-primary" onClick={send} disabled={busy}><Icon name="send" size={17} />Send request</button>
          <p className="muted small">{first} sees your profile and note, then accepts or declines. You can chat once they accept.</p>
        </div>
      )}
      {relation.status === 'requested' && (
        <div className="lp-state">
          <p><Icon name="clock" size={16} />Request sent. Waiting for {first} to reply.</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={withdraw} disabled={busy}>Withdraw request</button>
        </div>
      )}
      {relation.status === 'incoming' && (
        <div className="lp-state">
          <p><Icon name="inbox" size={16} />{first} sent you a request.</p>
          <Link className="btn btn-primary" to="/requests">Review request</Link>
        </div>
      )}
      {relation.status === 'connected' && (
        <div className="lp-state">
          <p className="ok"><Icon name="check" size={16} />You and {first} are connected.</p>
          <Link className="btn btn-primary" to={`/messages/${relation.matchId}`}><Icon name="chat" size={17} />Message {first}</Link>
          <Link className="btn btn-ghost btn-sm" to={`/agreement/${relation.matchId}`}><Icon name="doc" size={16} />House agreement</Link>
        </div>
      )}
      {relation.status === 'declined' && (
        <div className="lp-state">
          <p><Icon name="x" size={16} />{first} declined your request. You can send a new one after 30 days.</p>
        </div>
      )}
      {error && <p className="error-box">{error}</p>}
    </div>
  );
}

export default function ListingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { meta } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reporting, setReporting] = useState(false);
  const [photo, setPhoto] = useState(0);

  const load = async () => {
    try { setData(await api(`/listings/${id}`)); } catch (err) { setError(err.message); }
  };
  useEffect(() => { setData(null); setPhoto(0); load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <div className="center-pad">{error ? <p className="error-box">{error}</p> : <div className="spinner" />}</div>;

  const { listing, owner, own } = data;
  const first = owner.name.split(' ')[0];
  const room = isRoom(listing);
  const c = data.compatibility;
  const photos = listing.photos ?? [];

  async function toggleSave() {
    const saved = !data.saved;
    setData({ ...data, saved });
    try { await api(`/listings/${listing.id}/save`, { method: saved ? 'POST' : 'DELETE' }); } catch (err) { setError(err.message); }
  }
  async function hide() {
    if (!window.confirm(`Hide this listing? It won't show in your Browse again. ${first} won't be told.`)) return;
    try { await api(`/listings/${listing.id}/hide`, { method: 'POST' }); navigate('/browse', { replace: true }); } catch (err) { setError(err.message); }
  }

  const placeRows = room ? [
    ['Flat', labelFor(meta.flatTypes, listing.flatType), 'building'],
    ['Room', listing.roomType && (listing.roomType === 'private' ? 'Private room' : 'Shared room'), 'bed'],
    ['Furnishing', labelFor(meta.furnishing, listing.furnishing), 'box'],
    ['Lives there now', listing.flatmates != null ? `${listing.flatmates} ${listing.flatmates === 1 ? 'person' : 'people'}` : null, 'users'],
    ['Household', labelFor(meta.households, listing.household), 'home'],
    ['Rent', listing.rent != null ? `${formatINR(listing.rent)} / month` : null, 'wallet'],
    ['Deposit', listing.deposit != null ? formatINR(listing.deposit) : null, 'key'],
    ['Available from', listing.availableFrom ? formatDate(listing.availableFrom) : 'Now', 'calendar'],
  ] : [
    ['Budget', owner.budgetMin != null ? `${formatINR(owner.budgetMin)}–${formatINR(owner.budgetMax)} / month` : null, 'wallet'],
    ['Wants', listing.roomType && (listing.roomType === 'private' ? 'A private room' : 'A shared room is fine'), 'bed'],
    ['Prefers', labelFor(meta.households, listing.household) && `${labelFor(meta.households, listing.household)} household`, 'home'],
    ['Moving from', listing.availableFrom ? formatDate(listing.availableFrom) : 'Flexible', 'calendar'],
    ['Plans to stay', STAY[owner.stayLength], 'clock'],
    ['Area', [owner.area, owner.city].filter(Boolean).join(', '), 'pin'],
  ];

  const aboutRows = [
    ['Gender', genderLabel(meta, owner.gender), 'user'],
    ['Work', [owner.occupation, labelFor(meta.workStyles, owner.workStyle)].filter(Boolean).join(' · ') || null, 'laptop'],
    ['From', owner.hometown, 'home'],
    ['Speaks', owner.languages?.length ? owner.languages.join(', ') : null, 'chat'],
  ];
  const shared = (i) => c?.sharedInterests?.some((s) => s.toLowerCase() === i.toLowerCase());

  return (
    <div className="lp">
      <button type="button" className="link back-link" onClick={() => navigate(-1)}><Icon name="back" size={16} /> Back</button>

      {own && (
        <div className="info-box lp-own">
          This is your listing, as others see it. <Link className="link" to="/listing">Edit your listing</Link>
        </div>
      )}

      <section className={`lp-gallery${photos.length > 1 ? ' multi' : ''}`}>
        {photos.length ? (
          <>
            <img className="lp-main-photo" src={photos[photo].url} alt={`${listing.title}, photo ${photo + 1}`} />
            {photos.length > 1 && (
              <div className="lp-thumbs">
                {photos.map((p, i) => (
                  <button key={p.id} type="button" className={i === photo ? 'on' : ''} onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}`}>
                    <img src={p.url} alt="" />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="lp-noimg">
            <Icon name={room ? 'building' : 'search'} size={40} strokeWidth={1.5} />
            <span>{room ? 'No photos of the place yet' : `${first} is looking for a room`}</span>
          </div>
        )}
      </section>

      <div className="lp-layout">
        <div className="lp-main">
          <header className="lp-head">
            <span className={`lc-kind inline${room ? ' room' : ''}`}>{kindLabel(listing)}</span>
            <h1>{listing.title}</h1>
            <p className="muted lp-where"><Icon name="pin" size={15} />{[owner.area, owner.city].filter(Boolean).join(', ')} · Listed {timeAgo(listing.createdAt)}</p>
          </header>

          <section className="card lp-section">
            <h2>{room ? 'The place' : 'What they are looking for'}</h2>
            <Facts rows={placeRows} />
            {room && listing.amenities?.length > 0 && (
              <>
                <h3 className="lp-sub">Amenities</h3>
                <ul className="lp-amenities">
                  {listing.amenities.map((a) => <li key={a}><Icon name="check" size={14} />{labelFor(meta.amenities, a)}</li>)}
                </ul>
              </>
            )}
            {listing.description && (
              <>
                <h3 className="lp-sub">{room ? 'About the place' : 'In their words'}</h3>
                <p className="lp-desc">{listing.description}</p>
              </>
            )}
          </section>

          <section className="card lp-section">
            <h2>About {first}</h2>
            <div className="lp-person">
              <Avatar name={owner.name} photo={owner.photos?.[0]?.url} size={56} />
              <div>
                <p className="lp-person-name">{owner.name.split(' ')[0]}{owner.age ? `, ${owner.age}` : ''} <VerifiedBadge verified={owner.verified} compact /></p>
                {owner.verified && <VerifiedBadge verified={owner.verified} />}
              </div>
            </div>
            <Facts rows={aboutRows} />
            {owner.bio && <p className="lp-desc">{owner.bio}</p>}
            {owner.prompts?.length > 0 && (
              <ul className="lp-prompts">
                {owner.prompts.map((p) => (
                  <li key={p.id}><span className="muted small">{meta.prompts?.find((x) => x.id === p.id)?.label}</span><span>{p.answer}</span></li>
                ))}
              </ul>
            )}
            {owner.interests?.length > 0 && (
              <ul className="lp-tags">{owner.interests.map((i) => <li key={i} className={shared(i) ? 'shared' : ''}>{i}</li>)}</ul>
            )}
          </section>

          {c && (
            <section className="card lp-section">
              <h2>Living together</h2>
              <div className="lp-fit">
                <ScoreRing score={c.score} size={72} />
                <div>
                  <p className="lp-fit-title">{c.score}% habit fit</p>
                  <p className="muted small">Based on 22 everyday habits, and how much each matters to each of you. {first} fits what you care about {c.fitsYou}% · you fit theirs {c.fitsThem}%.</p>
                </div>
              </div>
              {c.strengths.length > 0 && (
                <div className="lp-chips"><span className="lp-chips-label ok"><Icon name="check" size={14} />You agree on</span>{c.strengths.map((s) => <span key={s.questionId}>{s.question}</span>)}</div>
              )}
              {c.conflicts.length > 0 && (
                <div className="lp-chips"><span className="lp-chips-label talk"><Icon name="chat" size={14} />Talk about first</span>{c.conflicts.map((s) => <span key={s.questionId}>{s.question}</span>)}</div>
              )}
              <Link to={`/users/${owner.id}`} className="link lp-compare">Compare every answer side by side <Icon name="chevron" size={15} /></Link>
            </section>
          )}
        </div>

        <aside className="lp-side">
          {!own && <RequestPanel data={data} onChange={load} />}
          {!own && (
            <div className="lp-tools">
              <button type="button" className={`lp-tool${data.saved ? ' on' : ''}`} onClick={toggleSave}><Icon name="bookmark" size={16} />{data.saved ? 'Saved' : 'Save'}</button>
              {data.relation.status !== 'connected' && <button type="button" className="lp-tool" onClick={hide}><Icon name="eyeOff" size={16} />Not for me</button>}
              <button type="button" className="lp-tool" onClick={() => setReporting(true)}><Icon name="flag" size={16} />Report</button>
            </div>
          )}
          {!own && (
            <p className="muted small lp-safety"><Icon name="shield" size={14} />Never pay a deposit or token amount before you have visited the place. <Link className="link" to="/safety">Safety tips</Link></p>
          )}
        </aside>
      </div>

      {reporting && (
        <ReportDialog
          user={owner}
          matchId={data.relation?.status === 'connected' ? data.relation.matchId : undefined}
          onClose={() => setReporting(false)}
          onDone={({ blocked }) => { setReporting(false); if (blocked) navigate('/browse', { replace: true }); }}
        />
      )}
    </div>
  );
}
