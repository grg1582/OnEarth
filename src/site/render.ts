import { GROUP_NAMES, SOURCES, type Group } from '../sources.ts';
import { CITIES } from './cities.ts';
import type { Card, EventView } from './model.ts';

/** Right to left on the screen, so that "right" is on the right. The order says nothing about importance. */
export const ORDER: Group[] = ['right', 'center', 'left', 'haredi', 'arab'];

const SOURCE_NAMES = new Map(SOURCES.map(s => [s.id, s.name]));

/** Maps a page name (home, ratings, or an event's slug) to its address. */
export type Href = (page: string) => string;

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
}

function safeUrl(url: string): string {
  return /^https?:\/\//.test(url) ? esc(url) : '#';
}

function time(iso: string): string {
  const text = new Intl.DateTimeFormat('he-IL', {
    timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(iso));
  return `<time datetime="${esc(iso)}">${esc(text)}</time>`;
}

function countArticles(n: number): string {
  return n === 1 ? 'כתבה אחת' : `${n} כתבות`;
}

export function coveredGroups(event: EventView): Group[] {
  return ORDER.filter(g => (event.sides[g]?.cards.length ?? 0) > 0);
}

/**
 * The side whose summary is open when the page loads. It changes from event to event,
 * so that no side is always read first.
 */
export function openingGroup(event: EventView): Group | undefined {
  const covered = coveredGroups(event);
  let sum = 0;
  for (const c of event.slug) sum += c.charCodeAt(0);
  return covered[sum % covered.length];
}

export function header(href: Href): string {
  const cities = CITIES.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  return `<div class="today"><div class="wrap"><p><span data-hebrew-date></span> <span data-gregorian-date></span></p>
<p><select aria-label="העיר שלך" data-city>${cities}</select><b data-temperature></b></p></div></div>
<header class="top"><div class="wrap">
<a class="logo" href="${href('home')}"><i aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></i>תמונה מלאה</a>
<a href="${href('ratings')}">איך אנחנו מסווגים</a>
</div></header>`;
}

export function footer(href: Href): string {
  return `<footer><div class="wrap">
<p>הסיכומים נכתבים בבינה מלאכותית מתוך הפרסומים של כל קבוצה, ונבדקים מולם לפני הפרסום.</p>
<p>נתוני מזג האוויר: <a href="https://www.met.no/en">MET Norway</a>, ברישיון <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
<p><a href="${href('ratings')}">איך אנחנו מסווגים אתרים</a></p>
</div></footer>`;
}

/** The list says nothing about sides. The split is shown only inside an event. */
export function home(events: EventView[], href: Href): string {
  const items = events.map((e, i) => {
    const total = coveredGroups(e).reduce((n, g) => n + e.sides[g]!.cards.length, 0);
    return `<li${i === 0 ? ' class="lead"' : ''}><a href="${href(e.slug)}">
<p class="meta">${esc(e.topic)}, ${time(e.updatedAt)}</p>
<h2>${esc(e.title)}</h2>
<p class="facts">${esc(e.facts)}</p>
<p class="meta">${countArticles(total)}</p>
</a></li>`;
  }).join('\n');
  return `<main class="wrap home"><h1>אותו אירוע, חמש נקודות מבט</h1><ol class="events">${items}</ol></main>`;
}

function card(c: Card): string {
  return `<li><a href="${safeUrl(c.url)}" target="_blank" rel="noopener">
<h5>${esc(c.title)}</h5>
${c.intro ? `<p>${esc(c.intro)}</p>` : ''}
<p class="meta">${time(c.publishedAt)}${c.translated ? ', תורגם מערבית' : ''} <span class="go">לכתבה המלאה</span></p></a></li>`;
}

/** One side's articles, outlet by outlet. */
function byOutlet(cards: Card[]): string {
  const outlets = new Map<string, Card[]>();
  for (const c of cards) outlets.set(c.sourceId, [...(outlets.get(c.sourceId) ?? []), c]);
  return [...outlets].map(([id, list]) =>
    `<h4>${esc(SOURCE_NAMES.get(id) ?? id)}</h4><ul class="cards">${list.map(card).join('\n')}</ul>`).join('\n');
}

export function eventPage(event: EventView, href: Href): string {
  const covered = coveredGroups(event);
  const open = openingGroup(event);
  const id = (g: Group) => `${event.slug}-${g}`;

  const tabs = ORDER.map(g => {
    const n = event.sides[g]?.cards.length ?? 0;
    if (!n) return `<button type="button" role="tab" aria-selected="false" disabled>${GROUP_NAMES[g]}<small>אין סיקור</small></button>`;
    return `<button type="button" role="tab" id="${id(g)}-tab" aria-controls="${id(g)}" aria-selected="${g === open}" tabindex="${g === open ? 0 : -1}">${GROUP_NAMES[g]}<small>${countArticles(n)}</small></button>`;
  }).join('');

  const panels = covered.map(g => {
    const points = event.sides[g]!.points;
    const body = points.length
      ? `<ul>${points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`
      : '<p>אין כרגע סיכום לקבוצה הזאת. הכותרות שלה מופיעות בהמשך העמוד.</p>';
    return `<div role="tabpanel" id="${id(g)}" aria-labelledby="${id(g)}-tab"${g === open ? '' : ' hidden'}>${body}</div>`;
  }).join('\n');

  const lists = covered.map(g => `<section><h3>${GROUP_NAMES[g]}</h3>${byOutlet(event.sides[g]!.cards)}</section>`).join('\n');

  return `<main class="wrap event"><article>
<p class="meta">${esc(event.topic)}, עודכן ${time(event.updatedAt)}</p>
<h1>${esc(event.title)}</h1>
<p class="facts">${esc(event.facts)}</p>
<div class="sides"><div class="tabs" role="tablist" aria-label="סיכום לפי קבוצה">${tabs}</div>
${panels}
<p class="note">סיכום בבינה מלאכותית, מתוך הכותרות והתקצירים שמופיעים למטה.</p></div>
<details class="report"><summary>דיווח על טעות</summary>
<form data-report="${esc(event.slug)}"><label for="${event.slug}-text">מה לא נכון בעמוד?</label>
<textarea id="${event.slug}-text" name="text" rows="3" maxlength="1000" required></textarea>
<button type="submit">שליחה</button><p role="status"></p></form></details>
<h2>הכתבות לפי דעה ולפי ערוץ</h2>
${lists}
</article></main>`;
}

export function ratingsPage(): string {
  const groups = ORDER.map(g => `<section><h3>${GROUP_NAMES[g]}</h3><p>${SOURCES.filter(s => s.group === g).map(s => esc(s.name)).join(', ')}</p></section>`).join('\n');
  return `<main class="wrap ratings"><h1>איך אנחנו מסווגים אתרים</h1>
<p>כל אתר חדשות שייך לקבוצה אחת קבועה. הסיווג מתאר את קו המערכת של האתר או את הקהל שהוא פונה אליו. הוא לא ציון על איכות או על אמינות, והוא לא נקבע לפי כתבה בודדת.</p>
<p>הסיווג הוא החלטה של העורכים ולא מדידה. מי שחושב שטעינו יכול לערער, ואם נשנה סיווג נכתוב כאן מה השתנה ולמה.</p>
<div class="groups">${groups}</div>
<h2>איך שומרים על איזון</h2>
<ul><li>לכל קבוצה אותו מקום ואותו אורך סיכום.</li>
<li>הסיכום שנפתח ראשון מתחלף מאירוע לאירוע.</li>
<li>אין צבעים לקבוצות, כדי שלא ייקשרו למפלגות.</li>
<li>כשקבוצה לא סיקרה אירוע, הכפתור שלה אפור. הכוונה היא רק לאתרים שברשימה הזאת.</li></ul></main>`;
}

export function loginPage(): string {
  return `<main class="login"><form data-login><i class="mark" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></i>
<h1>תמונה מלאה</h1><p>איך כל צד בישראל מסקר את אותו אירוע. האתר פתוח כרגע למוזמנים בלבד.</p>
<label for="code">קוד הכניסה שקיבלת</label><input id="code" name="code" autocomplete="off" required>
<button type="submit">כניסה</button></form></main>`;
}
