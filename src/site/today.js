// The line above the header: Hebrew date, then Gregorian date, then the reader's city and temperature.
// Runs in the browser, because the pages themselves are stored files.

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];

/** @param {number} n 1 to 999 @returns {string} */
export function hebrewNumber(n) {
  const rest = n % 100;
  const tail = rest === 15 ? 'טו' : rest === 16 ? 'טז' : TENS[Math.floor(rest / 10)] + ONES[rest % 10];
  const s = HUNDREDS[Math.floor(n / 100)] + tail;
  return s.length === 1 ? `${s}'` : `${s.slice(0, -1)}"${s.slice(-1)}`;
}

/** Sunset on the date's day, to within a few minutes. @param {Date} date @param {number} lat @param {number} lon @returns {Date} */
export function sunset(date, lat, lon) {
  const rad = Math.PI / 180;
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const day = (midnight - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5;
  const b = (2 * Math.PI * (day - 81)) / 364;
  const equation = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const tilt = -23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365) * rad;
  const angle = Math.acos((Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(tilt)) / (Math.cos(lat * rad) * Math.cos(tilt)));
  const hours = 12 - lon / 15 - equation / 60 + angle / rad / 15;
  return new Date(midnight + hours * 36e5);
}

/** The Hebrew day begins at sunset. @param {Date} now @param {number} lat @param {number} lon @returns {string} */
export function hebrewDate(now, lat, lon) {
  // Noon of the Israeli calendar day, which differs from the UTC day after midnight.
  const local = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now);
  const noon = new Date(`${local}T10:00:00Z`);
  const day = now >= sunset(noon, lat, lon) ? new Date(noon.getTime() + 864e5) : noon;
  const parts = new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {
    timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'long', year: 'numeric',
  }).formatToParts(day);
  const get = type => parts.find(p => p.type === type)?.value ?? '';
  return `${hebrewNumber(Number(get('day')))} ב${get('month')} ${hebrewNumber(Number(get('year')) % 1000)}`;
}

/** @param {Date} now @returns {string} */
export function gregorianDate(now) {
  return new Intl.DateTimeFormat('he-IL', {
    timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(now);
}
