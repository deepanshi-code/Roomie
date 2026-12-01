import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { availableLine, cardFacts, isRoom, kindLabel, personLine, priceLine } from '../listing.js';
import Avatar from './Avatar.jsx';
import Icon from './Icon.jsx';
import VerifiedBadge from './VerifiedBadge.jsx';

const STATUS = {
  requested: 'Request sent',
  incoming: 'Sent you a request',
  connected: 'Connected',
  declined: 'Not this time',
};

/** One listing in the Browse grid: the place first, then the person, then the habit fit. */
export default function ListingCard({ item, onToggleSave }) {
  const { meta } = useAuth();
  const { listing, owner, fit, saved, relation } = item;
  const photo = listing.photos?.[0]?.url;
  const status = STATUS[relation?.status];

  return (
    <article className={`lc${isRoom(listing) ? ' is-room' : ' is-seeking'}`}>
      <Link to={`/listings/${listing.id}`} className={`lc-media${photo ? '' : ' nophoto'}`} aria-label={listing.title}>
        {photo ? <img src={photo} alt="" loading="lazy" /> : (
          <span className="lc-placeholder" aria-hidden>
            <Icon name={isRoom(listing) ? 'building' : 'search'} size={18} strokeWidth={1.8} />
          </span>
        )}
        <span className={`lc-kind${isRoom(listing) ? ' room' : ''}`}>{kindLabel(listing)}</span>
        {status && <span className="lc-status">{status}</span>}
      </Link>
      {onToggleSave && (
        <button type="button" className={`lc-save${saved ? ' on' : ''}`} onClick={() => onToggleSave(item)} aria-pressed={saved} aria-label={saved ? 'Remove from saved' : 'Save listing'} title={saved ? 'Saved' : 'Save'}>
          <Icon name="bookmark" size={18} />
        </button>
      )}

      <Link to={`/listings/${listing.id}`} className="lc-body">
        <p className="lc-price">{priceLine(listing, owner)}</p>
        <h3 className="lc-title">{listing.title}</h3>
        <p className="lc-meta"><Icon name="calendar" size={14} />{availableLine(listing)}</p>
        {cardFacts(listing, meta).length > 0 && (
          <ul className="lc-facts">{cardFacts(listing, meta).map((f) => <li key={f}>{f}</li>)}</ul>
        )}
      </Link>

      <footer className="lc-foot">
        <Avatar name={owner.name} photo={owner.photos?.[0]?.url} size={30} />
        <span className="lc-person">{personLine(owner)} <VerifiedBadge verified={owner.verified} compact /></span>
        <span className="lc-fit" title={`Habit fit: ${fit.score}%. ${fit.agree.length ? `You agree on ${fit.agree.join(', ').toLowerCase()}.` : ''}`}>
          {fit.score}% habit fit
        </span>
      </footer>
    </article>
  );
}
