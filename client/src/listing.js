import { formatDate, formatINR, labelFor } from './utils.js';

/** Text helpers shared by listing cards, the listing page, requests and My listing. */

export const isRoom = (listing) => listing?.kind === 'room';

/** "₹7,000 / month" for rooms, "Budget ₹5,000–₹9,000" for people looking. */
export function priceLine(listing, owner) {
  if (isRoom(listing)) return listing.rent != null ? `${formatINR(listing.rent)} / month` : 'Rent not added yet';
  if (owner?.budgetMin != null) return `Budget ${formatINR(owner.budgetMin)}–${formatINR(owner.budgetMax)}`;
  return 'Budget not added';
}

export const availableLine = (listing) => (listing?.availableFrom
  ? `${isRoom(listing) ? 'Available' : 'Moving'} from ${formatDate(listing.availableFrom)}`
  : isRoom(listing) ? 'Available now' : 'Flexible move-in');

/** Short facts for cards, in order of importance. */
export function cardFacts(listing, meta) {
  return [
    listing.flatType && labelFor(meta?.flatTypes, listing.flatType),
    listing.roomType && (listing.roomType === 'private' ? 'Private room' : 'Shared room'),
    listing.furnishing && labelFor(meta?.furnishing, listing.furnishing),
    listing.household && labelFor(meta?.households, listing.household),
  ].filter(Boolean);
}

export const kindLabel = (listing) => (isRoom(listing) ? 'Room available' : 'Looking for a room');

/** The person behind a listing, in one line: "Ishita, 22 · MBA student". */
export function personLine(owner) {
  if (!owner) return '';
  const first = owner.name.split(' ')[0];
  return [`${first}${owner.age ? `, ${owner.age}` : ''}`, owner.occupation].filter(Boolean).join(' · ');
}
