export const PHONE_PATTERN = String.raw`(?=(?:[^0-9]*[0-9]){7})[0-9+\(\) .\-]{7,20}`;

const phonePattern = new RegExp('^(?:' + PHONE_PATTERN + ')$', 'v');

export function isPhoneNumber(value) {
  return phonePattern.test(value);
}

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
