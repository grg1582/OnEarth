// Writes the whole site as one page, for looking at the design before the site is online.
// Reads data/preview.json (EventView[]), which holds outlets' texts and so is not committed.
import { readFile, writeFile } from 'node:fs/promises';
import { readJson } from '../store.ts';
import { iconStyles } from './icons.ts';
import type { Article } from '../article.ts';
import type { EventView } from './model.ts';
import { CITIES } from './cities.ts';
import { aboutPage, eventPage, footer, header, home, loginPage, ratingsPage } from './render.ts';
import { temperatures } from './weather.ts';
import { copiedWords, hasQuotation } from '../summary-check.ts';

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

const email = process.env.CONTACT_EMAIL;
if (!email) throw new Error('Set CONTACT_EMAIL, the address on the About page, in .env');

const events = await readJson<EventView[]>('data/preview.json', []);
const collected = new Map((await readJson<Article[]>('data/articles.json', [])).map(a => [a.url, a]));
for (const e of events) {
  const texts = Object.values(e.sides).flatMap(s => s.cards.flatMap(c => {
    const a = collected.get(c.url);
    return a ? [c.title, a.title, a.excerpt] : [c.title];
  }));
  for (const p of Object.values(e.sides).flatMap(s => s.points)) {
    if (hasQuotation(p) || copiedWords(p, texts)) throw new Error(`${e.slug}: a summary quotes or copies an outlet: ${p}`);
  }
}
const href = (page: string) => `#${page}`;
const view = (name: string, body: string, chrome = true) =>
  `<div data-view="${name}" hidden>${chrome ? header(href) : ''}${body}${chrome ? footer(href) : ''}</div>`;

const css = await readFile(here('style.css'), 'utf8');
const today = (await readFile(here('today.js'), 'utf8')).replaceAll('export function', 'function');
// The preview cannot tell where the reader is, so it always shows Tel Aviv.
const city = CITIES.find(c => c.id === 'tel-aviv')!;
const weather = JSON.stringify({ city, temperature: (await temperatures())[city.id] });
const tabs = await readFile(here('tabs.js'), 'utf8');

const filter = await readFile(here('articles.js'), 'utf8');

const html = `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8">
<title>תמונה מלאה, תצוגה ראשונה</title>
<meta name="claude:search" content="Clickable preview of a Hebrew news comparison site, similar to Ground News. The reader enters a code, picks an event, and switches between short summaries of how five groups of Israeli outlets covered it, with the articles listed below. The home page has a large lead picture and a list with small pictures and coverage bars.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${await fonts()}
${css}
${await iconStyles()}
.try{padding:10px 18px;background:#ececec;font-size:14px;text-align:center}
</style></head><body>
<p class="try">תצוגה לתכנון, עם חדשות מ-28 בדצמבר. כל קוד כניסה יעבוד. העיר, המעלות והתמונות הן לדוגמה.</p>
${view('login', loginPage(), false)}
${view('home', home(events, href))}
${events.map(e => view(e.slug, eventPage(e, href))).join('\n')}
${view('about', aboutPage(href, email))}
${view('ratings', ratingsPage())}
<script>
{
${tabs}
${filter}
${today}
const { city, temperature } = ${weather};
const now = new Date();
const put = (name, text) => { for (const el of document.querySelectorAll(name)) el.textContent = text; };
put('[data-hebrew-date]', hebrewDate(now, city.lat, city.lon));
put('[data-gregorian-date]', gregorianDate(now));
put('[data-city]', city.name);
put('[data-temperature]', temperature === undefined ? '' : temperature + '°');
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
