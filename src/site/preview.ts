// Writes the whole site as one page, for looking at the design before the site is online.
// Reads data/preview.json (EventView[]), which holds outlets' texts and so is not committed.
import { readFile, writeFile } from 'node:fs/promises';
import { readJson } from '../store.ts';
import type { EventView } from './model.ts';
import { CITIES } from './cities.ts';
import { eventPage, footer, header, home, loginPage, ratingsPage } from './render.ts';
import { temperatures } from './weather.ts';

const here = (name: string) => new URL(name, import.meta.url);
const FONT_DIR = '../../node_modules/@fontsource/ibm-plex-sans-hebrew/files/ibm-plex-sans-hebrew';
const RANGES = { hebrew: 'U+0590-05FF, U+20AA, U+FB1D-FB4F', latin: 'U+0000-00FF, U+2000-206F' };

async function fonts(): Promise<string> {
  const faces: string[] = [];
  for (const [subset, range] of Object.entries(RANGES)) {
    for (const weight of [400, 600, 700]) {
      const file = await readFile(here(`${FONT_DIR}-${subset}-${weight}-normal.woff2`));
      faces.push(`@font-face{font-family:"IBM Plex Sans Hebrew";font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${file.toString('base64')}) format("woff2");unicode-range:${range}}`);
    }
  }
  return faces.join('\n');
}

const events = await readJson<EventView[]>('data/preview.json', []);
const href = (page: string) => `#${page}`;
const view = (name: string, body: string, chrome = true) =>
  `<div data-view="${name}" hidden>${chrome ? header(href) : ''}${body}${chrome ? footer(href) : ''}</div>`;

const css = await readFile(here('style.css'), 'utf8');
const today = (await readFile(here('today.js'), 'utf8')).replaceAll('export function', 'function');
const weather = JSON.stringify({ cities: CITIES, temperatures: await temperatures() });
const tabs = await readFile(here('tabs.js'), 'utf8');

const html = `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8">
<title>תמונה מלאה, תצוגה ראשונה</title>
<meta name="claude:search" content="Clickable preview of a Hebrew news comparison site, similar to Ground News. The reader enters a code, picks an event, and switches between short summaries of how five groups of Israeli outlets covered it, with the articles listed below. White, black type, phone first.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${await fonts()}
${css}
.try{padding:10px 18px;background:#ececec;font-size:14px;text-align:center}
</style></head><body>
<p class="try">תצוגה לתכנון, עם חדשות מ-28 בדצמבר. כל קוד כניסה יעבוד. המעלות נמדדו בזמן הכנת התצוגה.</p>
${view('login', loginPage(), false)}
${view('home', home(events, href))}
${events.map(e => view(e.slug, eventPage(e, href))).join('\n')}
${view('ratings', ratingsPage())}
<script>
{
${tabs}
${today}
const { cities, temperatures } = ${weather};
const showToday = id => {
  const city = cities.find(c => c.id === id) ?? cities[0];
  const now = new Date();
  const put = (name, text) => { for (const el of document.querySelectorAll(name)) el.textContent = text; };
  put('[data-hebrew-date]', hebrewDate(now, city.lat, city.lon));
  put('[data-gregorian-date]', gregorianDate(now));
  put('[data-temperature]', city.id in temperatures ? temperatures[city.id] + '°' : '');
  for (const el of document.querySelectorAll('[data-city]')) el.value = city.id;
};
let saved;
try { saved = localStorage.getItem('city'); } catch {}
showToday(saved ?? 'tel-aviv');
for (const el of document.querySelectorAll('[data-city]')) {
  el.addEventListener('change', () => {
    try { localStorage.setItem('city', el.value); } catch {}
    showToday(el.value);
  });
}
const views = [...document.querySelectorAll('[data-view]')];
const route = () => {
  const name = location.hash.slice(1);
  const found = views.find(v => v.dataset.view === name) ?? views[0];
  for (const v of views) v.hidden = v !== found;
  scrollTo(0, 0);
};
addEventListener('hashchange', route);
route();
document.querySelector('[data-login]').addEventListener('submit', e => { e.preventDefault(); location.hash = 'home'; });
for (const form of document.querySelectorAll('[data-report]')) {
  form.addEventListener('submit', e => {
    e.preventDefault();
    form.querySelector('[role=status]').textContent = 'תודה. באתר עצמו הדיווח יישלח אלינו, בתצוגה הזאת הוא לא נשלח.';
  });
}
}
</script></body></html>
`;
await writeFile('data/preview.html', html);
console.log(`data/preview.html: ${events.length} events, ${Math.round(html.length / 1024)} KB`);
