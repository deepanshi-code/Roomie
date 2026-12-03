import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from '../components/Icon.jsx';
import ListingCard from '../components/ListingCard.jsx';
import Tour from '../components/Tour.jsx';

const TABS = [
  { id: '', label: 'All listings' },
  { id: 'room', label: 'Rooms' },
  { id: 'seeking', label: 'People looking' },
  { id: 'saved', label: 'Saved' },
];
const BUDGETS = [5000, 6000, 7000, 8000, 10000, 12000, 15000, 20000];

const TOUR_STEPS = [
  { target: '.br-tabs', title: 'Rooms and people', text: 'Browse rooms people are offering, or people looking for a room or a flat to share. Saved keeps your shortlist.' },
  { target: '.br-filters', title: 'Narrow it down', text: 'Filter by budget, move-in date, room type and who lives there. Only people in your city whose budget and preferences fit are shown.' },
  { target: '.lc', title: 'A listing', text: 'Rent and the place first, then the person and how well your daily habits fit. Open it for the full details.' },
  { target: '.lc-save', title: 'Save for later', text: 'Bookmark listings to compare them later. Nobody is told.' },
  { target: '.nav a[href="/requests"]', title: 'Requests', text: 'To get in touch you send a request with a short note. The other person accepts or declines. Requests you receive show up here too.' },
  { target: '.nav a[href="/messages"]', title: 'Messages', text: 'Once a request is accepted you can chat, plan a visit and agree on house rules.' },
  { target: '.nav a[href="/listing"]', title: 'Your listing', text: 'This is what others see. Add your room details and photos, or describe what you are looking for.' },
];
const tourKey = (id) => `roomie_tour_done_${id}`;

export default function Browse() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [myListing, setMyListing] = useState(null);
  const [showTour, setShowTour] = useState(false);

  const tab = params.get('tab') ?? '';
  const filters = useMemo(() => ({
    maxRent: params.get('maxRent') ?? '',
    availableBy: params.get('availableBy') ?? '',
    roomType: params.get('roomType') ?? '',
    household: params.get('household') ?? '',
    verifiedOnly: params.get('verifiedOnly') === '1',
    sort: params.get('sort') ?? 'fit',
  }), [params]);
  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v === '' || v === false || v == null) next.delete(k); else next.set(k, v === true ? '1' : v);
    setParams(next, { replace: true });
  };
  const activeFilters = ['maxRent', 'availableBy', 'roomType', 'household', 'verifiedOnly'].filter((k) => params.get(k)).length;

  const load = useCallback(async () => {
    setError('');
    try {
      if (tab === 'saved') {
        setData(await api('/saved'));
        return;
      }
      const q = new URLSearchParams();
      if (tab) q.set('kind', tab);
      for (const [k, v] of Object.entries(filters)) if (v && k !== 'verifiedOnly') q.set(k, v);
      if (filters.verifiedOnly) q.set('verifiedOnly', '1');
      setData(await api(`/listings?${q}`));
    } catch (err) {
      setError(err.message);
    }
  }, [tab, filters]);

  useEffect(() => { setData(null); load(); }, [load]);
  useEffect(() => { api('/me/listing').then((r) => setMyListing(r.listing)).catch(() => {}); }, []);

  // First visit (or "Show app tour" from Profile): a short guided tour once listings have loaded.
  useEffect(() => {
    if (!data?.results?.length || showTour) return undefined;
    let done = false;
    try { done = localStorage.getItem(tourKey(user.id)) === '1'; } catch { /* ignore */ }
    if (!location.state?.tour && done) return undefined;
    const t = setTimeout(() => setShowTour(true), 400);
    return () => clearTimeout(t);
  }, [data, user.id, location.state, showTour]);
  const closeTour = useCallback(() => {
    try { localStorage.setItem(tourKey(user.id), '1'); } catch { /* ignore */ }
    setShowTour(false);
    if (location.state?.tour) navigate(`/browse${location.search}`, { replace: true, state: null });
  }, [user.id, location.state, location.search, navigate]);

  async function toggleSave(item) {
    const saved = !item.saved;
    setData((d) => ({ ...d, results: d.results.map((r) => (r.listing.id === item.listing.id ? { ...r, saved } : r)) }));
    try {
      await api(`/listings/${item.listing.id}/save`, { method: saved ? 'POST' : 'DELETE' });
      if (tab === 'saved' && !saved) setData((d) => ({ ...d, results: d.results.filter((r) => r.listing.id !== item.listing.id) }));
    } catch (err) {
      // Reload first (it clears old errors), then show why the bookmark went back.
      await load();
      setError(err.message);
    }
  }

  const results = data?.results ?? [];
  const count = tab === 'saved' ? results.length : data?.total ?? 0;

  return (
    <div className="br">
      <header className="br-head">
        <div>
          <h1>Find a room or a roommate</h1>
          <p className="muted">
            {data ? `${count} ${tab === 'saved' ? 'saved' : 'listings'} in ${user.city}` : `Listings in ${user.city}`}
            {tab !== 'saved' && ' that fit your budget and preferences'}
          </p>
        </div>
        {myListing && (
          <Link to="/listing" className={`br-mine${myListing.status === 'active' ? '' : ' paused'}`}>
            <Icon name={myListing.kind === 'room' ? 'building' : 'search'} size={18} />
            <span>
              <b>Your listing</b>
              <small>{myListing.status === 'active' ? 'Live: others can find you' : 'Paused: finish it to go live'}</small>
            </span>
            <Icon name="chevron" size={16} />
          </Link>
        )}
      </header>

      <nav className="br-tabs" aria-label="Listing type">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={tab === t.id ? 'on' : ''} aria-pressed={tab === t.id} onClick={() => setParam('tab', t.id)}>
            {t.id === 'saved' && <Icon name="bookmark" size={15} />}{t.label}
          </button>
        ))}
      </nav>

      {tab !== 'saved' && (
        <div className="br-filters" role="group" aria-label="Filters">
          <label className="br-filter">
            <span>Budget up to</span>
            <select value={filters.maxRent} onChange={(e) => setParam('maxRent', e.target.value)}>
              <option value="">Any</option>
              {BUDGETS.map((b) => <option key={b} value={b}>₹{b.toLocaleString('en-IN')}</option>)}
            </select>
          </label>
          <label className="br-filter">
            <span>Move in by</span>
            <input type="date" value={filters.availableBy} onChange={(e) => setParam('availableBy', e.target.value)} />
          </label>
          <label className="br-filter">
            <span>Room</span>
            <select value={filters.roomType} onChange={(e) => setParam('roomType', e.target.value)}>
              <option value="">Any</option>
              <option value="private">Private room</option>
              <option value="shared">Shared room</option>
            </select>
          </label>
          <label className="br-filter">
            <span>Household</span>
            <select value={filters.household} onChange={(e) => setParam('household', e.target.value)}>
              <option value="">Any</option>
              <option value="female">Women only</option>
              <option value="male">Men only</option>
              <option value="mixed">Mixed</option>
            </select>
          </label>
          <label className="br-filter br-check">
            <input type="checkbox" checked={filters.verifiedOnly} onChange={(e) => setParam('verifiedOnly', e.target.checked)} />
            <span>Verified only</span>
          </label>
          <label className="br-filter br-sort">
            <span>Sort</span>
            <select value={filters.sort} onChange={(e) => setParam('sort', e.target.value === 'fit' ? '' : e.target.value)}>
              <option value="fit">Best habit fit</option>
              <option value="newest">Newest</option>
              <option value="rent">Lowest price</option>
            </select>
          </label>
          {activeFilters > 0 && (
            <button type="button" className="link br-clear" onClick={() => setParams(tab ? { tab } : {}, { replace: true })}>
              Clear filters ({activeFilters})
            </button>
          )}
        </div>
      )}

      {error && <p className="error-box">{error}</p>}
      {!data && !error && <div className="center-pad"><div className="spinner" /></div>}

      {data && results.length > 0 && (
        <div className="br-grid">
          {results.map((item) => <ListingCard key={item.listing.id} item={item} onToggleSave={toggleSave} />)}
        </div>
      )}

      {data && results.length === 0 && (
        <div className="card br-empty">
          <span className="br-empty-icon"><Icon name={tab === 'saved' ? 'bookmark' : 'search'} size={26} /></span>
          <h2>{tab === 'saved' ? 'Nothing saved yet' : 'No listings match'}</h2>
          <p className="muted">
            {tab === 'saved'
              ? 'Tap the bookmark on any listing to keep it here.'
              : activeFilters
                ? 'Try removing a filter or raising your budget.'
                : `There are no listings in ${user.city} that fit your budget and preferences yet. Widening your budget or making fewer things dealbreakers shows more people.`}
          </p>
          {tab !== 'saved' && !activeFilters && <Link className="btn btn-ghost" to="/profile/edit">Edit preferences</Link>}
        </div>
      )}

      {showTour && <Tour steps={TOUR_STEPS} onClose={closeTour} />}
    </div>
  );
}
