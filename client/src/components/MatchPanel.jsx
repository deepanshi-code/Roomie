import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { CATEGORY_ICON } from '../vibes.js';
import { formatDate, formatINR, genderLabel } from '../utils.js';
import { useAuth } from '../context/AuthContext.jsx';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';
import ScoreRing from './ScoreRing.jsx';
import VerifiedBadge from './VerifiedBadge.jsx';

/**
 * Questions worth raising early: real conflicts first, otherwise the answers that differ most.
 * `weight` only reflects how much each question matters to YOU (the other person's priorities
 * are private), so ties are broken by what you care about.
 */
export function talkingPoints(compatibility) {
  const differing = compatibility.breakdown
    .filter((r) => r.similarity < 1)
    .sort((a, b) => a.similarity - b.similarity || (b.weight ?? 0) - (a.weight ?? 0));
  const cared = differing.filter((r) => (r.weight ?? 0) > 0);
  const rows = compatibility.conflicts.length
    ? compatibility.conflicts
    : (cared.length ? cared : differing).slice(0, 2);
  return rows.map((r) => ({
    topic: r.question,
    category: r.category,
    you: r.you,
    them: r.them,
    prompt: `About ${r.question.toLowerCase()}: I'm "${r.you}" and you said "${r.them}". How would we make that work?`,
  }));
}

/** Right column of the chat: who they are, why you match, what to discuss, and next steps. */
export default function MatchPanel({ id, user, compatibility, listing, onPrompt, onClose, onReport }) {
  const { meta } = useAuth();
  const [agreement, setAgreement] = useState(undefined);
  useEffect(() => {
    let cancelled = false;
    api(`/matches/${id}/agreement`).then((r) => { if (!cancelled) setAgreement(r.agreement); }).catch(() => { if (!cancelled) setAgreement(null); });
    return () => { cancelled = true; };
  }, [id]);

  const first = user.name.split(' ')[0];
  const points = talkingPoints(compatibility);
  const agreed = agreement && agreement.agreedByMe && agreement.agreedByThem;
  const agreementText = agreement === undefined ? 'Checking…'
    : agreed ? 'You both agreed to the house rules.'
      : agreement?.agreedByMe ? `Waiting for ${first} to agree.`
        : agreement?.agreedByThem ? `${first} agreed. Your turn to review.`
          : 'A draft based on both your answers is ready to edit.';

  return (
    <aside className="match-panel card" aria-label={`About ${first}`}>
      {onClose && (
        <button type="button" className="icon-btn mp-close" onClick={onClose} aria-label="Close details"><Icon name="x" size={18} /></button>
      )}
      <div className="mp-person">
        <Avatar name={user.name} photo={user.photos?.[0]?.url} size={48} />
        <div>
          <h2>{user.name.split(' ')[0]}{user.age ? `, ${user.age}` : ''} <VerifiedBadge verified={user.verified} compact /></h2>
          <p className="muted small">{[genderLabel(meta, user.gender), user.occupation].filter(Boolean).join(' · ') || 'No details added'}</p>
          <p className="muted small"><Icon name="pin" size={13} />{[user.area, user.city].filter(Boolean).join(', ') || '—'}</p>
        </div>
      </div>

      {listing && (
        <Link to={`/listings/${listing.id}`} className="mp-listing">
          <span className="mp-listing-media">
            {listing.photo ? <img src={listing.photo} alt="" /> : <Icon name={listing.kind === 'room' ? 'building' : 'search'} size={20} />}
          </span>
          <span className="mp-listing-text">
            <small>{first}'s listing · {listing.kind === 'room' ? 'Room available' : 'Looking for a room'}</small>
            <b>{listing.title}</b>
            <span>
              {listing.kind === 'room'
                ? (listing.rent != null ? `${formatINR(listing.rent)} / month` : 'Rent not added')
                : `Budget ${formatINR(user.budgetMin)}–${formatINR(user.budgetMax)}`}
              {' · '}{listing.availableFrom ? formatDate(listing.availableFrom) : 'Flexible'}
            </span>
          </span>
          <Icon name="chevron" size={16} />
        </Link>
      )}

      <div className="mp-fit">
        <ScoreRing score={compatibility.score} size={48} />
        <div>
          <b>{compatibility.score}% habit fit</b>
          <Link to={`/users/${user.id}`} className="link small">Compare every answer</Link>
        </div>
      </div>

      {compatibility.strengths.length > 0 && (
        <section className="mp-section">
          <h3><Icon name="sparkle" size={16} />Where you agree</h3>
          <ul className="mp-list">
            {compatibility.strengths.map((s) => (
              <li key={s.questionId}>
                <Icon name={CATEGORY_ICON[s.category] ?? 'check'} size={16} />
                <span><b>{s.question}</b><span className="muted">{s.you === s.them ? `Both: ${s.them}` : `${s.you} / ${s.them}`}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {points.length > 0 && (
        <section className="mp-section">
          <h3><Icon name="chat" size={16} />{compatibility.conflicts.length ? 'Talk about first' : 'Worth a quick chat'}</h3>
          <ul className="mp-list">
            {points.map((p) => (
              <li key={p.topic}>
                <Icon name={CATEGORY_ICON[p.category] ?? 'info'} size={16} />
                <span><b>{p.topic}</b><span className="muted">You: {p.you} · {first}: {p.them}</span></span>
                {onPrompt && <button type="button" className="mp-ask" onClick={() => onPrompt(p.prompt)}>Ask</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mp-section mp-agreement">
        <h3><Icon name="doc" size={16} />Roommate agreement</h3>
        <p className="muted small">{agreementText}</p>
        <Link to={`/agreement/${id}`} className={`btn btn-sm ${agreed ? 'btn-ghost' : 'btn-primary'}`}>{agreed ? 'View agreement' : 'Open agreement'}</Link>
      </section>

      <section className="mp-section mp-safety">
        <h3><Icon name="shield" size={16} />Before you meet</h3>
        <ul>
          <li>Meet somewhere public first and tell a friend.</li>
          <li>Visit the flat in person before agreeing to anything.</li>
          <li>Never pay a deposit before you have seen the place.</li>
        </ul>
        <Link to="/safety" className="ts-mp-link">More in the Safety Centre <Icon name="chevron" size={14} /></Link>
      </section>

      {onReport && (
        <button type="button" className="ts-quiet-link ts-mp-report" onClick={onReport}>
          <Icon name="flag" size={14} />Report a problem
        </button>
      )}
    </aside>
  );
}
