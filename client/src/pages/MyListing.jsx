import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from '../components/Icon.jsx';
import { formatINR, prepareImage } from '../utils.js';

const toForm = (l) => ({
  kind: l.kind,
  title: l.title ?? '',
  description: l.description ?? '',
  rent: l.rent ?? '',
  deposit: l.deposit ?? '',
  flatType: l.flatType ?? '',
  furnishing: l.furnishing ?? '',
  household: l.household ?? '',
  flatmates: l.flatmates ?? '',
  roomType: l.roomType ?? '',
  availableFrom: l.availableFrom ?? '',
  amenities: l.amenities ?? [],
});

function Segmented({ value, options, onChange, label }) {
  return (
    <div className="ml-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Photos of the place (not of you): upload, remove. Saves immediately. */
function PlacePhotos({ listing, setListing, max }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function onPick(e) {
    const files = [...e.target.files].slice(0, max - listing.photos.length);
    e.target.value = '';
    setBusy(true);
    setError('');
    try {
      for (const f of files) {
        const form = new FormData();
        form.append('photo', await prepareImage(f), 'room.jpg');
        setListing((await api('/me/listing/photos', { method: 'POST', form })).listing);
      }
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function remove(id) {
    try { setListing((await api(`/me/listing/photos/${id}`, { method: 'DELETE' })).listing); } catch (err) { setError(err.message); }
  }
  return (
    <div className="ml-photos">
      {listing.photos.map((p, i) => (
        <figure key={p.id}>
          <img src={p.url} alt={`Photo ${i + 1} of the place`} />
          {i === 0 && <span className="ml-cover">Cover</span>}
          <button type="button" className="icon-btn" onClick={() => remove(p.id)} aria-label={`Remove photo ${i + 1}`}><Icon name="x" size={14} /></button>
        </figure>
      ))}
      {listing.photos.length < max && (
        <button type="button" className="ml-add-photo" onClick={() => input.current.click()} disabled={busy}>
          {busy ? <span className="spinner small-spinner" /> : <><Icon name="camera" size={20} /><span>Add photos</span></>}
        </button>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={onPick} />
      <p className="muted small ml-hint">Bedroom, common area, kitchen and bathroom. Photos are resized and their location data removed before upload.</p>
      {error && <p className="error-box">{error}</p>}
    </div>
  );
}

export default function MyListing() {
  const { user, meta } = useAuth();
  const [listing, setListing] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/me/listing').then((r) => { setListing(r.listing); setForm(toForm(r.listing)); }).catch((e) => setError(e.message));
  }, []);

  if (!listing || !form) return <div className="center-pad">{error ? <p className="error-box">{error}</p> : <div className="spinner" />}</div>;
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setNotice(''); };
  const room = form.kind === 'room';

  async function save(statusOverride) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const body = {
        ...form,
        rent: form.rent === '' ? null : Number(form.rent),
        deposit: form.deposit === '' ? null : Number(form.deposit),
        flatmates: form.flatmates === '' ? null : Number(form.flatmates),
        ...(statusOverride ? { status: statusOverride } : {}),
      };
      const r = await api('/me/listing', { method: 'PUT', body });
      setListing(r.listing);
      setForm(toForm(r.listing));
      setNotice(statusOverride === 'active' ? 'Your listing is live.' : statusOverride === 'paused' ? 'Your listing is paused.' : 'Saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const live = listing.status === 'active';

  return (
    <div className="ml">
      <header className="ml-head">
        <div>
          <h1>Your listing</h1>
          <p className="muted">This is what people see in Browse. Clear details and real photos get more serious requests.</p>
        </div>
        <Link className="btn btn-ghost btn-sm" to={`/listings/${listing.id}`}><Icon name="search" size={16} />View as others see it</Link>
      </header>

      <div className={`ml-status card${live ? ' live' : ''}`}>
        <span className="ml-dot" aria-hidden />
        <div>
          <b>{live ? 'Live' : 'Paused'}</b>
          <p className="muted small">{live ? 'People who fit your budget and preferences can find it and send you requests.' : room && listing.rent == null ? 'Add the rent and save, then put it live.' : 'Hidden from Browse. Existing chats are not affected.'}</p>
        </div>
        <button type="button" className={`btn btn-sm ${live ? 'btn-ghost' : 'btn-primary'}`} disabled={busy} onClick={() => save(live ? 'paused' : 'active')}>
          {live ? 'Pause listing' : 'Put it live'}
        </button>
      </div>

      <section className="card ml-section">
        <h2>What are you listing?</h2>
        <Segmented label="Listing type" value={form.kind} onChange={(v) => set('kind', v)} options={meta.listingKinds} />
        <label className="field"><span className="field-label">Title</span>
          <input value={form.title} maxLength={80} onChange={(e) => set('title', e.target.value)}
            placeholder={room ? 'e.g. Private room in a 2 BHK, Clement Town' : 'e.g. Looking for a private room near Prem Nagar'} />
        </label>
      </section>

      {room ? (
        <section className="card ml-section">
          <h2>The place</h2>
          <div className="ml-grid">
            <label className="field"><span className="field-label">Rent for this room, per month</span>
              <div className="input-prefix"><span>₹</span><input type="number" min={0} step={500} value={form.rent} onChange={(e) => set('rent', e.target.value)} placeholder="7,000" /></div>
            </label>
            <label className="field"><span className="field-label">Deposit <span className="muted">· optional</span></span>
              <div className="input-prefix"><span>₹</span><input type="number" min={0} step={500} value={form.deposit} onChange={(e) => set('deposit', e.target.value)} placeholder="14,000" /></div>
            </label>
            <label className="field"><span className="field-label">Flat</span>
              <select value={form.flatType} onChange={(e) => set('flatType', e.target.value)}>
                <option value="">Choose…</option>{meta.flatTypes.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </label>
            <label className="field"><span className="field-label">Furnishing</span>
              <select value={form.furnishing} onChange={(e) => set('furnishing', e.target.value)}>
                <option value="">Choose…</option>{meta.furnishing.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </label>
            <label className="field"><span className="field-label">People living there now</span>
              <input type="number" min={0} max={12} value={form.flatmates} onChange={(e) => set('flatmates', e.target.value)} placeholder="1" />
            </label>
            <label className="field"><span className="field-label">Available from</span>
              <input type="date" value={form.availableFrom} onChange={(e) => set('availableFrom', e.target.value)} />
            </label>
          </div>
          <div className="field"><span className="field-label">Room</span>
            <Segmented label="Room type" value={form.roomType} onChange={(v) => set('roomType', v)} options={[{ id: 'private', label: 'Private room' }, { id: 'shared', label: 'Shared room' }]} />
          </div>
          <div className="field"><span className="field-label">Household</span>
            <Segmented label="Household" value={form.household} onChange={(v) => set('household', v)} options={meta.households} />
          </div>
          <div className="field"><span className="field-label">Amenities</span>
            <div className="ml-chips">
              {meta.amenities.map((a) => {
                const on = form.amenities.includes(a.id);
                return (
                  <button key={a.id} type="button" className={on ? 'on' : ''} aria-pressed={on}
                    onClick={() => set('amenities', on ? form.amenities.filter((x) => x !== a.id) : [...form.amenities, a.id])}>
                    {on && <Icon name="check" size={13} />}{a.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="field"><span className="field-label">Photos of the place</span>
            <PlacePhotos listing={listing} setListing={setListing} max={meta.maxListingPhotos} />
          </div>
        </section>
      ) : (
        <section className="card ml-section">
          <h2>What you are looking for</h2>
          <p className="muted small">Your budget ({formatINR(user.budgetMin)}–{formatINR(user.budgetMax)}) and area come from your profile. <Link className="link" to="/profile/edit">Change them</Link></p>
          <div className="field"><span className="field-label">Room</span>
            <Segmented label="Room type" value={form.roomType} onChange={(v) => set('roomType', v)} options={[{ id: 'private', label: 'A private room' }, { id: 'shared', label: 'Sharing is fine' }]} />
          </div>
          <div className="field"><span className="field-label">Household you prefer</span>
            <Segmented label="Household" value={form.household} onChange={(v) => set('household', v)} options={meta.households} />
          </div>
          <label className="field"><span className="field-label">Moving from</span>
            <input type="date" value={form.availableFrom} onChange={(e) => set('availableFrom', e.target.value)} />
          </label>
        </section>
      )}

      <section className="card ml-section">
        <h2>{room ? 'Describe the place' : 'Describe what you need'}</h2>
        <label className="field">
          <textarea rows={5} maxLength={meta.maxDescription} value={form.description} onChange={(e) => set('description', e.target.value)}
            placeholder={room ? 'Light, noise, nearby market and transport, house rules, what the other flatmates are like.' : 'Where you work or study, when you need to move, what kind of flat and flatmates you are looking for.'} />
          <span className="muted small right">{form.description.length}/{meta.maxDescription}</span>
        </label>
      </section>

      {error && <p className="error-box">{error}</p>}
      {notice && <p className="info-box">{notice}</p>}
      <div className="ml-actions">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => save()}>{busy ? 'Saving…' : 'Save listing'}</button>
      </div>
    </div>
  );
}
