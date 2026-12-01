/**
 * Choices for listings. A listing is either a room someone offers ("room") or a person looking for a
 * room or a flat to share ("seeking"). Every member has exactly one listing, created when they finish
 * setting up their profile, which they can edit or pause.
 */
export const LISTING_KINDS = [
  { id: 'room', label: 'Room available' },
  { id: 'seeking', label: 'Looking for a room' },
];

export const FLAT_TYPES = [
  { id: '1rk', label: '1 RK' },
  { id: '1bhk', label: '1 BHK' },
  { id: '2bhk', label: '2 BHK' },
  { id: '3bhk', label: '3 BHK' },
  { id: '4bhk', label: '4+ BHK' },
  { id: 'pg', label: 'PG / hostel' },
];

export const FURNISHING = [
  { id: 'furnished', label: 'Furnished' },
  { id: 'semi', label: 'Semi-furnished' },
  { id: 'unfurnished', label: 'Unfurnished' },
];

/** Who lives in the flat now (rooms) or who the person would prefer to live with (seeking). */
export const HOUSEHOLDS = [
  { id: 'female', label: 'Women only' },
  { id: 'male', label: 'Men only' },
  { id: 'mixed', label: 'Mixed' },
];

export const AMENITIES = [
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'ac', label: 'AC' },
  { id: 'washing_machine', label: 'Washing machine' },
  { id: 'fridge', label: 'Fridge' },
  { id: 'kitchen', label: 'Kitchen access' },
  { id: 'attached_bath', label: 'Attached bathroom' },
  { id: 'balcony', label: 'Balcony' },
  { id: 'parking', label: 'Parking' },
  { id: 'power_backup', label: 'Power backup' },
  { id: 'water_purifier', label: 'Water purifier' },
  { id: 'cook', label: 'Cook available' },
  { id: 'housekeeping', label: 'Housekeeping' },
];

export const MAX_LISTING_PHOTOS = 8;
export const MAX_REQUEST_NOTE = 300;
export const MAX_DESCRIPTION = 1000;
