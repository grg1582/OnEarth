import { GROUP_NAMES, SOURCES, type Group } from '../sources.ts';
import type { Card, EventView, Picture } from './model.ts';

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
  return `<div class="today"><div class="wrap"><p><span data-hebrew-date></span> <span data-gregorian-date></span></p>
<p><span data-city></span><b data-temperature></b></p></div></div>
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

function credit(p: Picture): string {
  return `תמונת ארכיון: <a href="${safeUrl(p.page)}">${esc(p.author)}, Wikimedia Commons</a>, ברישיון <a href="${safeUrl(p.licenseUrl)}">${esc(p.license)}</a>`;
}

function picture(p: Picture | undefined): string {
  return p ? `<img src="${esc(p.src)}" alt="${esc(p.alt)}">` : '';
}

export function home(events: EventView[], href: Href): string {
  const items = events.map((e, i) => {
    const { share, leader } = shares(e);
    if (i === 0) {
      return `<li class="lead"><a href="${href(e.slug)}">${picture(e.picture)}
<div><h2>${esc(e.title)}</h2>${bar(share)}</div></a>
${e.picture ? `<details class="credit"><summary aria-label="פרטי התמונה">i</summary><p>${credit(e.picture)}</p></details>` : ''}</li>`;
    }
    const sources = countSources(e);
    return `<li><a href="${href(e.slug)}"><div>
<p class="meta">${esc(e.topic)}, ${time(e.updatedAt)}</p>
<h2>${esc(e.title)}</h2>
<p class="coverage">${miniBar(share)}${leader ? `${share[leader]}% ${GROUP_NAMES[leader]}, ` : ''}${sources === 1 ? 'מקור אחד' : `${sources} מקורות`}</p>
</div>${picture(e.picture)}</a></li>`;
  }).join('\n');
  const pictures = events.flatMap(e => e.picture ? [`<li>${esc(e.picture.alt)}. ${credit(e.picture)}</li>`] : []);
  return `<main class="wrap home"><h1>אותו אירוע, חמש נקודות מבט</h1><ol class="events">${items}</ol>
${pictures.length ? `<details class="credits"><summary>קרדיט לתמונות</summary><ul>${pictures.join('')}</ul></details>` : ''}</main>`;
}

function outletName(id: string): string {
  return SOURCE_NAMES.get(id) ?? id;
}

function icon(id: string): string {
  const name = esc(outletName(id));
  return `<span class="src src-${esc(id)}" role="img" aria-label="${name}" title="${name}">${name}</span>`;
}

/** Whole percentages that add up to exactly 100. */
export function percentages(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const exact = counts.map(n => (n * 100) / total);
  const whole = exact.map(Math.floor);
  const byRest = exact.map((x, i) => ({ i, rest: x - whole[i]! })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  const left = 100 - whole.reduce((a, b) => a + b, 0);
  for (const { i } of byRest.slice(0, left)) whole[i]!++;
  return whole;
}

/** Each side's share of the articles on an event. `leader` is the side with the most, unless it is a tie. */
function shares(event: EventView): { share: Record<Group, number>; leader: Group | undefined } {
  const counts = ORDER.map(g => event.sides[g]?.cards.length ?? 0);
  const whole = percentages(counts);
  const most = Math.max(...counts);
  const leaders = ORDER.filter((_, i) => counts[i] === most);
  return {
    share: Object.fromEntries(ORDER.map((g, i) => [g, whole[i]!])) as Record<Group, number>,
    leader: leaders.length === 1 ? leaders[0] : undefined,
  };
}

function countSources(event: EventView): number {
  return new Set(coveredGroups(event).flatMap(g => event.sides[g]!.cards.map(c => c.sourceId))).size;
}

function bar(share: Record<Group, number>): string {
  return `<div class="bar">${ORDER.filter(g => share[g]).map(g =>
    `<span class="c-${g}" style="flex-grow:${share[g]}">${GROUP_NAMES[g]} <b>${share[g]}%</b></span>`).join('')}</div>`;
}

function miniBar(share: Record<Group, number>): string {
  return `<span class="mini" aria-hidden="true">${ORDER.filter(g => share[g]).map(g =>
    `<i class="c-${g}" style="flex-grow:${share[g]}"></i>`).join('')}</span>`;
}

const FROM: Record<Group, string> = {
  right: 'מהימין', center: 'מהמרכז', left: 'מהשמאל', haredi: 'מהמגזר החרדי', arab: 'מהחברה הערבית',
};

/** The share of articles by side, and which outlets covered the event. */
function distribution(event: EventView): string {
  const { share, leader } = shares(event);
  const line = leader ? `${share[leader]}% מהכתבות הן ${FROM[leader]}` : 'אין קבוצה אחת שפרסמה יותר מכולן';
  const columns = ORDER.map(g => {
    const outlets = [...new Set((event.sides[g]?.cards ?? []).map(c => c.sourceId))];
    return `<li class="${outlets.length ? `c-${g}` : 'none'}"><div><p>${outlets.map(icon).join('')}</p></div>${GROUP_NAMES[g]}</li>`;
  }).join('');
  return `<section class="split"><h2>פילוח הסיקור</h2><p>${line}</p>
${bar(share)}<ul class="columns">${columns}</ul></section>`;
}

function card(c: Card, group: Group): string {
  return `<li data-group="${group}" data-source="${esc(c.sourceId)}"><a href="${safeUrl(c.url)}" target="_blank" rel="noopener">
<p class="by">${icon(c.sourceId)}<strong>${esc(outletName(c.sourceId))}</strong><span class="side c-${group}">${GROUP_NAMES[group]}</span></p>
<h3>${esc(c.title)}</h3>
${c.intro ? `<p>${esc(c.intro)}</p>` : ''}
<p class="meta">${time(c.publishedAt)}${c.translated ? ', תורגם מערבית' : ''}</p></a></li>`;
}

/** All the articles, newest first, with a tab for each side, a search field and a filter by outlet. */
function articles(event: EventView): string {
  const all = coveredGroups(event)
    .flatMap(group => event.sides[group]!.cards.map(c => ({ c, group })))
    .sort((a, b) => b.c.publishedAt.localeCompare(a.c.publishedAt));
  const tabs = ORDER.map(g => {
    const n = event.sides[g]?.cards.length ?? 0;
    return `<button type="button" data-show="${g}" aria-pressed="false"${n ? '' : ' disabled'}>${GROUP_NAMES[g]} <small>${n}</small></button>`;
  }).join('');
  const outlets = coveredGroups(event).flatMap(g => [...new Set(event.sides[g]!.cards.map(c => c.sourceId))]);
  const slug = esc(event.slug);
  return `<section class="articles" data-articles><div class="head"><h2>${countArticles(all.length)}</h2>
<div class="tools"><button type="button" data-toggle="${slug}-search" aria-expanded="false" aria-controls="${slug}-search" aria-label="חיפוש בכתבות"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg></button>
<button type="button" data-toggle="${slug}-outlets" aria-expanded="false" aria-controls="${slug}-outlets" aria-label="סינון לפי ערוץ"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18M6 12h12M9 17h6"/></svg></button></div>
<div class="filter"><button type="button" data-show="" aria-pressed="true">הכל</button>${tabs}</div></div>
<div id="${slug}-search" class="extra" hidden><input type="search" aria-label="חיפוש בכתבות" placeholder="חיפוש בכתבות" data-search></div>
<div id="${slug}-outlets" class="extra outlets" hidden>${outlets.map(o => `<button type="button" data-outlet="${esc(o)}" aria-pressed="false">${esc(outletName(o))}</button>`).join('')}</div>
<ul class="cards">${all.map(({ c, group }) => card(c, group)).join('\n')}</ul><p class="empty" hidden>אין כתבות שמתאימות לסינון.</p></section>`;
}

export function eventPage(event: EventView, href: Href): string {
  const covered = coveredGroups(event);
  const open = openingGroup(event);
  const id = (g: Group) => `${event.slug}-${g}`;

  const tabs = ORDER.map(g => event.sides[g]?.cards.length
    ? `<button type="button" role="tab" id="${id(g)}-tab" aria-controls="${id(g)}" aria-selected="${g === open}" tabindex="${g === open ? 0 : -1}">${GROUP_NAMES[g]}</button>`
    : `<button type="button" role="tab" aria-selected="false" aria-label="${GROUP_NAMES[g]}, אין סיקור" disabled>${GROUP_NAMES[g]}</button>`).join('');

  const panels = covered.map(g => {
    const points = event.sides[g]!.points;
    const body = points.length
      ? `<ul>${points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`
      : '<p>אין כרגע סיכום לקבוצה הזאת. הכותרות שלה מופיעות בהמשך העמוד.</p>';
    return `<div role="tabpanel" id="${id(g)}" aria-labelledby="${id(g)}-tab"${g === open ? '' : ' hidden'}>${body}</div>`;
  }).join('\n');

  return `<main class="wrap"><article class="event"><div class="story">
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
</div>
${distribution(event)}
${articles(event)}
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
<li>הצבעים בפילוח נבחרו כדי להבדיל בין הקבוצות, ולא לפי צבעי מפלגות.</li>
<li>האחוזים בפילוח הם לפי מספר הכתבות. אתר שפרסם כמה כתבות על אותו אירוע נספר כמה פעמים.</li>
<li>כשקבוצה לא סיקרה אירוע, הכפתור שלה אפור. הכוונה היא רק לאתרים שברשימה הזאת.</li></ul></main>`;
}

export function loginPage(): string {
  return `<main class="login"><form data-login><i class="mark" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></i>
<h1>תמונה מלאה</h1><p>איך כל צד בישראל מסקר את אותו אירוע. האתר פתוח כרגע למוזמנים בלבד.</p>
<label for="code">קוד הכניסה שקיבלת</label><input id="code" name="code" autocomplete="off" required>
<button type="submit">כניסה</button></form></main>`;
}
