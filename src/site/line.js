// Fills the line above the header. The page's `data-here` holds the reader's city and temperature, when they are known.
const here = JSON.parse(document.body.dataset.here || '{}');
const now = new Date();
const put = (name, text) => { for (const el of document.querySelectorAll(name)) el.textContent = text; };
// Without a city, the Hebrew day changes at sunset in Jerusalem.
put('[data-hebrew-date]', hebrewDate(now, here.lat ?? 31.77, here.lon ?? 35.21));
put('[data-gregorian-date]', gregorianDate(now));
put('[data-city]', here.city ?? '');
put('[data-temperature]', here.temperature === undefined ? '' : `${here.temperature}°`);
