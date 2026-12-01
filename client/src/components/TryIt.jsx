import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDate, formatINR, labelFor } from '../utils.js';
import Icon from './Icon.jsx';

/** The 4 habits a visitor answers on the landing page to get a quick habit fit with real listings. */
const QUICK = ['sleep', 'dishes', 'guests', 'smoking'];
const PAGE = 6;

/** Quick fit on the answered habits only, same ordinal similarity the real engine uses. */
function quickScore(values, mine, meta) {
  const sims = [];
  for (const qid of QUICK) {
    if (mine[qid] === undefined || values[qid] === undefined) continue;
    const steps = meta.questions.find((q) => q.id === qid).options.length - 1;
    sims.push(1 - Math.abs(mine[qid] - values[qid]) / steps);
  }
  return sims.length ? Math.round((sims.reduce((a, b) => a + b, 0) / sims.length) * 100) : null;
}

/** A listing as logged-out visitors see it: headline facts and a first name only. */
function PreviewCard({ p, score, onJoin }) {
  const { meta } = useAuth();
  const l = p.listing;
  const room = l.kind === 'room';
  const price = room
    ? (l.rent != null ? `${formatINR(l.rent)} / month` : 'Rent on request')
    : `Budget ${formatINR(p.budgetMin)}–${formatINR(p.budgetMax)}`;
  const facts = [
    l.flatType && labelFor(meta?.flatTypes, l.flatType),
    l.roomType && (l.roomType === 'private' ? 'Private room' : 'Shared room'),
    l.furnishing && labelFor(meta?.furnishing, l.furnishing),
  ].filter(Boolean);
  return (
    <article className="lc try-lc">
      <div className="lc-media nophoto">
        <span className="lc-placeholder" aria-hidden />
        <span className={`lc-kind${room ? ' room' : ''}`}>{room ? 'Room available' : 'Looking for a room'}</span>
      </div>
      <div className="lc-body">
        <p className="lc-price">{price}</p>
        <h3 className="lc-title">{l.title}</h3>
        <p className="lc-meta"><Icon name="calendar" size={14} />{l.availableFrom ? `${room ? 'Available' : 'Moving'} from ${formatDate(l.availableFrom)}` : 'Flexible'}</p>
        {facts.length > 0 && <ul className="lc-facts">{facts.map((f) => <li key={f}>{f}</li>)}</ul>}
      </div>
      <footer className="lc-foot">
        <span className="lc-person">
          {[`${p.firstName}, ${p.age}`, p.occupation].filter(Boolean).join(' · ')}
          {p.verified && <span className="try-verified" title={`Verified ${p.verified === 'student' ? 'student' : 'work email'}`}><Icon name="check" size={11} strokeWidth={3.5} /></span>}
        </span>
        <span className={`lc-fit${score === null ? ' muted' : ''}`}>{score === null ? 'Answer to see fit' : `${score}% quick fit`}</span>
      </footer>
      <button type="button" className="btn btn-ghost btn-sm try-request" onClick={() => onJoin(p.firstName)}><Icon name="send" size={15} />Send request</button>
    </article>
  );
}

export default function TryIt({ onJoin }) {
  const { meta } = useAuth();
  const [mine, setMine] = useState({});
  const [data, setData] = useState(null);
  const [city, setCity] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api(`/public/preview${city ? `?city=${encodeURIComponent(city)}` : ''}`)
      .then((d) => { if (!cancelled) { setData(d); setShown(PAGE); } })
      .catch(() => { if (!cancelled) setError('Could not load listings right now.'); });
    return () => { cancelled = true; };
  }, [city]);

  const answered = Object.keys(mine).length;
  // Best quick fit first once the visitor has answered something. Only people with a live listing.
  const people = useMemo(() => {
    if (!data || !meta) return [];
    const scored = data.people.filter((p) => p.listing).map((p) => ({ p, score: quickScore(p.values, mine, meta) }));
    return answered ? [...scored].sort((a, b) => b.score - a.score) : scored;
  }, [data, mine, meta, answered]);

  const pick = (qid, value) => setMine((m) => ({ ...m, [qid]: value }));

  if (!meta) return null;

  return (
    <div className="try try-market">
      <div className="card try-questions reveal">
        <p className="eyebrow grad-text">Step 1 · Tell us 4 habits</p>
        {QUICK.map((qid) => {
          const q = meta.questions.find((x) => x.id === qid);
          return (
            <div key={qid} className="try-q">
              <h4>{q.text}</h4>
              <div className="try-options">
                {q.options.map((opt, idx) => (
                  <button key={opt} type="button" className={`try-opt${mine[qid] === idx ? ' on' : ''}`} onClick={() => pick(qid, idx)} aria-pressed={mine[qid] === idx}>
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        <p className="muted small try-note">
          {answered < QUICK.length
            ? `${answered}/${QUICK.length} answered. The full app uses 22 questions and how much each one matters to you.`
            : 'Listings are now sorted by your quick fit. The full app uses 22 questions for a more accurate score.'}
        </p>
      </div>

      <div className="try-deck-wrap reveal">
        <div className="try-deck-head">
          <p className="eyebrow grad-text">Step 2 · Listings{data?.city ? ` in ${data.city}` : ''}</p>
          {data?.cities.length > 1 && (
            <div className="try-cities" role="radiogroup" aria-label="City">
              {data.cities.map((c) => (
                <button key={c.city} type="button" role="radio" aria-checked={data.city === c.city}
                  className={`chip chip-btn${data.city === c.city ? ' chip-on' : ''}`} onClick={() => setCity(c.city)}>
                  {c.city}
                </button>
              ))}
            </div>
          )}
        </div>

        {error && <p className="error-box">{error}</p>}
        {!data && !error && <div className="center-pad"><div className="spinner" /></div>}
        {data && people.length === 0 && <p className="muted">No live listings in {data.city} yet.</p>}
        {data && people.length > 0 && (
          <>
            <div className="try-grid">
              {people.slice(0, shown).map(({ p, score }) => <PreviewCard key={p.key} p={p} score={score} onJoin={onJoin} />)}
            </div>
            <div className="try-more">
              {shown < people.length && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShown((n) => n + PAGE)}>Show more listings</button>}
              <span className="muted small">First names and the basics only until you join. No photos, no full names.</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
