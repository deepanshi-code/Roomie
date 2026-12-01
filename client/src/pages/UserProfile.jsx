import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Avatar from '../components/Avatar.jsx';
import Breakdown from '../components/Breakdown.jsx';
import Icon from '../components/Icon.jsx';
import ReportDialog from '../components/ReportDialog.jsx';
import ScoreRing from '../components/ScoreRing.jsx';
import VerifiedBadge from '../components/VerifiedBadge.jsx';
import { personLine } from '../listing.js';
import { genderLabel, labelFor } from '../utils.js';

const RELATION = {
  connected: 'You are connected',
  requested: 'Request sent, waiting for a reply',
  incoming: 'They sent you a request',
  declined: 'They declined your last request',
};

/** Someone's profile and the full side-by-side comparison of your answers. Getting in touch happens via their listing. */
export default function UserProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { meta } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    setData(null);
    api(`/users/${id}`).then(setData).catch((e) => setError(e.message));
  }, [id]);

  if (!data) return <div className="center-pad">{error ? <p className="error-box">{error}</p> : <div className="spinner" />}</div>;
  const { user, compatibility: c, relation, listing } = data;
  const first = user.name.split(' ')[0];
  const rows = [
    ['Gender', genderLabel(meta, user.gender)],
    ['Work', [user.occupation, labelFor(meta.workStyles, user.workStyle)].filter(Boolean).join(' · ')],
    ['From', user.hometown],
    ['Speaks', user.languages?.join(', ')],
    ['Area', [user.area, user.city].filter(Boolean).join(', ')],
  ].filter(([, v]) => v);

  return (
    <div className="up">
      <button type="button" className="link back-link" onClick={() => navigate(-1)}><Icon name="back" size={16} /> Back</button>

      <section className="card up-head">
        <Avatar name={user.name} photo={user.photos?.[0]?.url} size={72} />
        <div className="up-id">
          <h1>{personLine(user)} <VerifiedBadge verified={user.verified} compact /></h1>
          {user.verified && <VerifiedBadge verified={user.verified} />}
          <dl className="up-facts">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {user.bio && <p className="up-bio">{user.bio}</p>}
        </div>
        <div className="up-side">
          <div className="up-fit"><ScoreRing score={c.score} size={64} /><span>{c.score}% habit fit</span></div>
          {RELATION[relation.status] && <p className="up-rel"><Icon name={relation.status === 'connected' ? 'check' : 'clock'} size={15} />{RELATION[relation.status]}</p>}
          {relation.status === 'connected' && <Link className="btn btn-primary btn-sm" to={`/messages/${relation.matchId}`}><Icon name="chat" size={16} />Message {first}</Link>}
          {relation.status === 'incoming' && <Link className="btn btn-primary btn-sm" to="/requests">Review request</Link>}
          {listing && <Link className="btn btn-ghost btn-sm" to={`/listings/${listing.id}`}><Icon name={listing.kind === 'room' ? 'building' : 'search'} size={16} />View {first}'s listing</Link>}
          <button type="button" className="ts-quiet-link" onClick={() => setReporting(true)}><Icon name="flag" size={14} />Report or block</button>
        </div>
      </section>

      {user.prompts?.length > 0 && (
        <section className="card up-prompts">
          <h2>In {first}'s words</h2>
          <ul className="lp-prompts">
            {user.prompts.map((p) => <li key={p.id}><span className="muted small">{meta.prompts?.find((x) => x.id === p.id)?.label}</span><span>{p.answer}</span></li>)}
          </ul>
        </section>
      )}

      <Breakdown compatibility={c} name={first} />

      {reporting && (
        <ReportDialog
          user={user}
          matchId={relation.status === 'connected' ? relation.matchId : undefined}
          onClose={() => setReporting(false)}
          onDone={({ blocked }) => { setReporting(false); if (blocked) navigate('/browse', { replace: true }); }}
        />
      )}
    </div>
  );
}
