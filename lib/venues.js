// Shared venue catalogue: rates, facilities and bookable time slots.
// Imported by both the booking form (browser) and the API (server) so the
// estimate shown to the user always matches the amount stored on the booking.

export const VENUE_NAMES = ['Aaram Baug', 'Jannatul Hussain'];

export const RATES = {
  'Aaram Baug': {
    'Gents - Masjid & Shahen': {
      'Food Packet': { noAc: 1000, ac: 2000 },
      'Niyaz Serving': { noAc: 3000, ac: 4000 },
    },
    'Gents & Ladies Hall': {
      'Food Packet': { noAc: 5500, ac: 6000 },
      'Niyaz Serving': { noAc: 6500, ac: 7500 },
    },
  },
  'Jannatul Hussain': {
    'Gents Hall': {
      'Food Packet': { noAc: 750, ac: 2000 },
      'Niyaz Serving': { noAc: 1500, ac: 3000 },
    },
    'Gents & Ladies Hall': {
      'Food Packet': { noAc: 1500, ac: 4000 },
      'Niyaz Serving': { noAc: 3000, ac: 5000 },
    },
  },
};

export const EVENT_TYPES = [
  'Majlis',
  'Mehfil',
  'Jashan',
  'Matam',
  'Niyaz',
  'Quran Khwani',
  'Education',
  'Community',
  'Other',
];

// Every slot is at most 2 hours long. A venue can host one event per slot.
export const TIME_SLOTS = [
  { id: '08-10', start: '08:00', end: '10:00', label: '8:00 AM – 10:00 AM' },
  { id: '10-12', start: '10:00', end: '12:00', label: '10:00 AM – 12:00 PM' },
  { id: '12-14', start: '12:00', end: '14:00', label: '12:00 PM – 2:00 PM' },
  { id: '14-16', start: '14:00', end: '16:00', label: '2:00 PM – 4:00 PM' },
  { id: '16-18', start: '16:00', end: '18:00', label: '4:00 PM – 6:00 PM' },
  { id: '18-20', start: '18:00', end: '20:00', label: '6:00 PM – 8:00 PM' },
  { id: '20-22', start: '20:00', end: '22:00', label: '8:00 PM – 10:00 PM' },
];

export function slotById(id) {
  return TIME_SLOTS.find((slot) => slot.id === id) || null;
}

export function isAcAllowed(venue, facility) {
  return !(venue === 'Jannatul Hussain' && facility === 'Gents & Ladies Hall');
}

export function calculateEstimate({ venue, facility, arrangement, airConditioning, extraHours }) {
  const rate = RATES[venue]?.[facility]?.[arrangement];
  if (!rate) return null;

  const ac = Boolean(airConditioning) && isAcAllowed(venue, facility);
  const base = ac ? rate.ac : rate.noAc;
  const cleaning =
    venue === 'Aaram Baug' && facility === 'Gents & Ladies Hall' && arrangement === 'Niyaz Serving'
      ? 500
      : 0;
  const extension = venue === 'Aaram Baug' && ac ? (Number(extraHours) || 0) * 500 : 0;

  return { base, cleaning, extension, total: base + cleaning + extension, ac };
}

export const money = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

export function formatDate(isoDate) {
  if (!isoDate) return '';
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
