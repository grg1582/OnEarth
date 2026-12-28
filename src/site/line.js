// Fills the line above the header.
const now = new Date();
const put = (name, text) => { for (const el of document.querySelectorAll(name)) el.textContent = text; };
// The Hebrew day changes at sunset in Jerusalem.
put('[data-hebrew-date]', hebrewDate(now, 31.77, 35.21));
put('[data-gregorian-date]', gregorianDate(now));
