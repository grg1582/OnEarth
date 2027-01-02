// Writes the whole site as one page, for looking at the design before the site is online.
// Reads data/site.json, which holds outlets' headlines and so is not committed.
import { writeFile } from 'node:fs/promises';
import { readJson, SITE_FILE } from '../store.ts';
import { fontFaces, script, stylesheet } from './assets.ts';
import { iconStyles } from './icons.ts';
import type { EventView } from './model.ts';
import { cutPictures } from './pictures.ts';
import { aboutPage, copyrightPage, eventPage, footer, header, home, loginPage, ratingsPage, timeline } from './render.ts';

const email = process.env.CONTACT_EMAIL;
if (!email) throw new Error('Set CONTACT_EMAIL, the address on the About page, in .env');

const stored = await readJson<EventView[]>(SITE_FILE, []);
if (!stored.length) throw new Error(`No events in ${SITE_FILE}. Run "npm run build-view" first.`);
const events = await cutPictures(stored, (_, webp) => `data:image/webp;base64,${webp.toString('base64')}`);
const href = (page: string) => `#${page}`;
const view = (name: string, body: string, chrome = true) =>
  `<div data-view="${name}" hidden>${chrome ? header(href) : ''}${body}${chrome ? footer(href) : ''}</div>`;

const html = `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8">
<title>תמונה מלאה, תצוגה ראשונה</title>
<meta name="claude:search" content="Clickable preview of a Hebrew news comparison site, similar to Ground News. The reader enters a code, picks an event, and switches between short summaries of how five groups of Israeli outlets covered it, with the articles listed below. The home page has a large lead picture and a list with small pictures and coverage bars.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${await fontFaces((_, body) => `data:font/woff2;base64,${body.toString('base64')}`)}
${await stylesheet()}
${await iconStyles()}
.try{padding:10px 18px;background:#ececec;font-size:14px;text-align:center}
</style></head><body>
<p class="try">תצוגה לתכנון, עם חדשות מ-28 בדצמבר. כל קוד כניסה יעבוד. התמונות הן לדוגמה.</p>
${view('login', loginPage(href), false)}
${view('home', home(events.filter(e => !e.later), href))}
${view('timeline', timeline(events.filter(e => !e.later), href))}
${events.map(e => view(e.slug, eventPage(e, href))).join('\n')}
${view('about', aboutPage(href, email))}
${view('ratings', ratingsPage(href))}
${view('copyright', copyrightPage(href, email))}
<script type="module">
${await script(['tabs.js', 'articles.js', 'coverage.js', 'line.js'])}
const views = [...document.querySelectorAll('[data-view]')];
const route = () => {
  const name = location.hash.slice(1);
  if (document.getElementById(name)?.closest('[data-view=about]')) return;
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
    form.querySelector('[role=status]').textContent = 'תודה. באתר עצמו הדיווח יישלח, ובתצוגה הזאת הוא לא נשלח.';
  });
}
</script></body></html>
`;
await writeFile('data/preview.html', html);
console.log(`data/preview.html: ${events.length} events, ${Math.round(html.length / 1024)} KB`);
