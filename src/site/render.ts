import { BY_POPULARITY, GROUP_NAMES, LINK_ONLY, SLOT_NAMES, SOURCES, type Group, type Slot, type Source } from '../sources.ts';
import type { Card, EventView, Picture } from './model.ts';

/** Right to left on the screen, so that "right" is on the right. The order says nothing about importance. */
export const ORDER: Group[] = ['right', 'center', 'left', 'haredi', 'arab'];

/** The sides of the coverage split, in the same direction. */
export const SLOTS: Slot[] = ['right', 'center', 'center-left', 'left', 'haredi', 'arab'];

const OUTLETS = new Map([...SOURCES, ...LINK_ONLY].map(s => [s.id, s]));

function slotOf(s: Source): Slot {
  return s.slot ?? s.group;
}

/** Maps a page name (home, about, ratings, or an event's slug) to its address. */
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

function byPopularity(a: string, b: string): number {
  return BY_POPULARITY.indexOf(a) - BY_POPULARITY.indexOf(b);
}

/**
 * The articles by their place in the split. Every outlet's newest article comes first, from the most popular
 * outlet to the least, then every outlet's second article, and so on.
 */
function cardsBySlot(event: EventView): Record<Slot, Card[]> {
  const out = Object.fromEntries(SLOTS.map(s => [s, [] as Card[]])) as Record<Slot, Card[]>;
  for (const g of coveredGroups(event)) {
    for (const c of event.sides[g]!.cards) {
      const outlet = OUTLETS.get(c.sourceId);
      out[outlet ? slotOf(outlet) : g].push(c);
    }
  }
  for (const s of SLOTS) {
    const seen: Record<string, number> = {};
    out[s] = out[s]
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
      .map(c => ({ c, turn: seen[c.sourceId] = (seen[c.sourceId] ?? 0) + 1 }))
      .sort((a, b) => a.turn - b.turn || byPopularity(a.c.sourceId, b.c.sourceId))
      .map(({ c }) => c);
  }
  return out;
}

/**
 * The side whose summary is open when the page loads. It changes from event to event,
 * so that no side is always read first.
 */
export function openingGroup(event: EventView): Group | undefined {
  const covered = coveredGroups(event);
  const summarised = covered.filter(g => event.sides[g]!.points.length);
  const from = summarised.length ? summarised : covered;
  let sum = 0;
  for (const c of event.slug) sum += c.charCodeAt(0);
  return from[sum % from.length];
}

const SLOGAN = 'לקרוא, להשוות, להחליט לבד';

/** A picture frame around one subject. It is black, so that it favours no side's colour. */
const MARK = '<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.3 7.5V1.3H7.5M16.5 1.3H22.7V7.5M22.7 16.5V22.7H16.5M7.5 22.7H1.3V16.5"/><circle cx="12" cy="12" r="5.2"/></svg>';

export function header(href: Href): string {
  return `<div class="today"><div class="wrap"><p><span data-hebrew-date></span> <span data-gregorian-date></span></p>
<p><span data-city></span><b data-temperature></b></p></div></div>
<header class="top"><div class="wrap">
<a class="logo" href="${href('home')}">${MARK}תמונה מלאה</a>
<a href="${href('ratings')}">איך אנחנו מסווגים</a>
</div></header>`;
}

export function footer(href: Href): string {
  return `<footer><div class="wrap">
<p>הסיכומים נכתבים בבינה מלאכותית מתוך הפרסומים של כל קבוצה, ונבדקים מולם לפני הפרסום.</p>
<p>נתוני מזג האוויר: <a href="https://www.met.no/en">MET Norway</a>, ברישיון <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
<p class="links"><a href="${href('about')}">אודות ויצירת קשר</a> <a href="${href('ratings')}">איך אנחנו מסווגים אתרים</a></p>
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
    const { share, leaders } = shares(e);
    if (i === 0) {
      return `<li class="lead"><a href="${href(e.slug)}">${picture(e.picture)}
<div><h2>${esc(e.title)}</h2>${bar(share)}</div></a>
${e.picture ? `<details class="credit"><summary aria-label="פרטי התמונה">i</summary><p>${credit(e.picture)}</p></details>` : ''}</li>`;
    }
    const sources = countSources(e);
    return `<li><a href="${href(e.slug)}"><div>
<p class="meta">${esc(e.topic)}, ${time(e.updatedAt)}</p>
<h2>${esc(e.title)}</h2>
<p class="coverage">${miniBar(share)}<span>${leaders.length ? `${leading(share, leaders)}, ` : ''}${sources === 1 ? 'מקור אחד' : `${sources} מקורות`}</span></p>
</div>${picture(e.picture)}</a></li>`;
  }).join('\n');
  const pictures = events.flatMap(e => e.picture ? [`<li>${esc(e.picture.alt)}. ${credit(e.picture)}</li>`] : []);
  return `<main class="wrap home"><h1>${SLOGAN}</h1><ol class="events">${items}</ol>
${pictures.length ? `<details class="credits"><summary>קרדיט לתמונות</summary><ul>${pictures.join('')}</ul></details>` : ''}</main>`;
}

function outletName(id: string): string {
  return OUTLETS.get(id)?.name ?? id;
}

function icon(id: string): string {
  const name = esc(outletName(id));
  return `<span class="src src-${esc(id)}" role="img" aria-label="${name}" title="${name}">${name}</span>`;
}

/** Whole percentages. Equal counts always get equal percentages, so the total can be 99 or 101. */
export function percentages(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  return counts.map(n => (n ? Math.max(1, Math.round((n * 100) / total)) : 0));
}

/** Each side's share of the articles on an event. `leaders` are the sides with the most: more than one in a tie. */
function shares(event: EventView): { share: Record<Slot, number>; leaders: Slot[] } {
  const cards = cardsBySlot(event);
  const counts = SLOTS.map(s => cards[s].length);
  const whole = percentages(counts);
  const most = Math.max(...counts);
  return {
    share: Object.fromEntries(SLOTS.map((s, i) => [s, whole[i]!])) as Record<Slot, number>,
    leaders: most ? SLOTS.filter((_, i) => counts[i] === most) : [],
  };
}

/** "א", "א וב" or "א, ב וג". */
function list(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ו${words.at(-1)}`;
}

/** For example "33% ימין", or in a tie "33% שמאל, 33% ערבי". */
function leading(share: Record<Slot, number>, leaders: Slot[]): string {
  return leaders.map(s => `<span>${share[s]}% ${SLOT_NAMES[s]}</span>`).join(', ');
}

function countSources(event: EventView): number {
  return new Set(coveredGroups(event).flatMap(g => event.sides[g]!.cards.map(c => c.sourceId))).size;
}

function bar(share: Record<Slot, number>): string {
  return `<div class="bar">${SLOTS.filter(s => share[s]).map(s =>
    `<span class="c-${s}" style="flex-grow:${share[s]}">${SLOT_NAMES[s]} <b>${share[s]}%</b></span>`).join('')}</div>`;
}

function miniBar(share: Record<Slot, number>): string {
  return `<span class="mini" aria-hidden="true">${SLOTS.filter(s => share[s]).map(s =>
    `<i class="c-${s}" style="flex-grow:${share[s]}"></i>`).join('')}</span>`;
}

const FROM: Record<Slot, string> = {
  right: 'מהימין', center: 'מהמרכז', 'center-left': 'מהמרכז-שמאל', left: 'מהשמאל', haredi: 'מהמגזר החרדי', arab: 'מהחברה הערבית',
};

/** The most circles in a column. When there are more outlets, the last circle says how many are not shown. */
const COLUMN_MAX = 6;

function column(ids: string[]): string {
  if (ids.length <= COLUMN_MAX) return ids.map(icon).join('');
  const shown = ids.slice(0, COLUMN_MAX - 1);
  return `${shown.map(icon).join('')}<span class="src more">+${ids.length - shown.length}</span>`;
}

/** Beside the summary: how many outlets covered the event, and how the articles are split between the sides. */
function coverage(event: EventView): string {
  const { share, leaders } = shares(event);
  const cards = cardsBySlot(event);
  const outlets = Object.fromEntries(SLOTS.map(s => [s, [...new Set(cards[s].map(c => c.sourceId))]])) as Record<Slot, string[]>;
  const rows: [string, string | number][] = [
    ['סך כל מקורות החדשות', countSources(event)],
    ...SLOTS.map((s): [string, number] => [SLOT_NAMES[s], outlets[s].length]),
    ['עדכון אחרון', time(event.updatedAt)],
    ['פילוח הסיקור', leading(share, leaders)],
  ];
  const from = list(leaders.map(s => FROM[s]));
  const line = leaders.length === 1 ? `${share[leaders[0]!]}% מהכתבות הן ${from}` : `הכי הרבה כתבות הן ${from}, במידה שווה`;
  const segments = SLOTS.filter(s => share[s]).map(s =>
    `<span class="c-${s}" style="flex-grow:${share[s]}" title="${SLOT_NAMES[s]}">${share[s]}%</span>`).join('');
  const columns = SLOTS.map(s =>
    `<li class="${outlets[s].length ? `c-${s}` : 'none'}"><div><p>${column(outlets[s])}</p></div>${SLOT_NAMES[s]}</li>`).join('');
  return `<aside class="coverage-side"><section class="details"><h2>פרטי הסיקור</h2>
<dl>${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl></section>
<section class="split"><h2>פילוח הסיקור</h2><p>${line}</p>
<div class="bar">${segments}</div><ul class="columns">${columns}</ul></section></aside>`;
}

function card(c: Card, slot: Slot): string {
  const meta = [
    c.publishedAt ? time(c.publishedAt) : '',
    c.translated ? 'תורגם מערבית' : '',
    c.publishedAt ? '' : 'לא נכללה בסיכום',
  ].filter(Boolean).join(', ');
  return `<li data-group="${slot}" data-source="${esc(c.sourceId)}"><a href="${safeUrl(c.url)}" target="_blank" rel="noopener">
<p class="by">${icon(c.sourceId)}<strong>${esc(outletName(c.sourceId))}</strong><span class="side c-${slot}">${SLOT_NAMES[slot]}</span></p>
<h3>${esc(c.title)}</h3>
<p class="meta">${meta}</p></a></li>`;
}

/**
 * All the articles, with a tab for each side, a search field and a filter by outlet. The full list takes
 * one article from each side in turn, so that no side fills the top of it. It starts with the side whose
 * summary is open, and articles.js keeps to that when the reader opens another summary. Showing one side
 * leaves that side's own order.
 */
function articles(event: EventView, open: Group | undefined): string {
  const cards = cardsBySlot(event);
  const from = open ? SLOTS.indexOf(open) : 0;
  const turns = [...SLOTS.slice(from), ...SLOTS.slice(0, from)];
  const longest = Math.max(...SLOTS.map(s => cards[s].length));
  const all = Array.from({ length: longest }, (_, i) => turns.flatMap(slot => cards[slot].slice(i, i + 1).map(c => ({ c, slot })))).flat();
  const tabs = SLOTS.map(s => {
    const n = cards[s].length;
    return `<button type="button" data-show="${s}" aria-pressed="false"${n ? '' : ' disabled'}>${SLOT_NAMES[s]} <small>${n}</small></button>`;
  }).join('');
  const outlets = SLOTS.flatMap(s => [...new Set(cards[s].map(c => c.sourceId))]);
  const slug = esc(event.slug);
  return `<section class="articles" data-articles><div class="head"><h2>${countArticles(all.length)}</h2>
<div class="tools"><button type="button" data-toggle="${slug}-search" aria-expanded="false" aria-controls="${slug}-search" aria-label="חיפוש בכתבות"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg></button>
<button type="button" data-toggle="${slug}-outlets" aria-expanded="false" aria-controls="${slug}-outlets" aria-label="סינון לפי ערוץ"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18M6 12h12M9 17h6"/></svg></button></div>
<div class="filter"><button type="button" data-show="" aria-pressed="true">הכל</button>${tabs}</div></div>
<div id="${slug}-search" class="extra" hidden><input type="search" aria-label="חיפוש בכתבות" placeholder="חיפוש בכתבות" data-search></div>
<div id="${slug}-outlets" class="extra outlets" hidden>${outlets.map(o => `<button type="button" data-outlet="${esc(o)}" aria-pressed="false">${esc(outletName(o))}</button>`).join('')}</div>
<ul class="cards">${all.map(({ c, slot }) => card(c, slot)).join('\n')}</ul><p class="empty" hidden>אין כתבות שמתאימות לסינון.</p>
<button type="button" class="more-articles" data-more hidden>עוד כתבות</button></section>`;
}

export function eventPage(event: EventView, href: Href): string {
  const covered = coveredGroups(event);
  const open = openingGroup(event);
  const id = (g: Group) => `${event.slug}-${g}`;

  const tabs = ORDER.map(g => event.sides[g]?.cards.length
    ? `<button type="button" role="tab" data-side="${g}" id="${id(g)}-tab" aria-controls="${id(g)}" aria-selected="${g === open}" tabindex="${g === open ? 0 : -1}">${GROUP_NAMES[g]}</button>`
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
<div class="sides"><div class="tabs" role="tablist" aria-label="סיכום לפי קבוצה">${tabs}</div>
${panels}
<p class="note">סיכום בבינה מלאכותית, מתוך הפרסומים של כל קבוצה. כתבה שלא נכללה בו מסומנת ברשימת הכתבות.</p></div>
<details class="report"><summary>דיווח על טעות</summary>
<form data-report="${esc(event.slug)}"><label for="${event.slug}-text">מה לא נכון בעמוד?</label>
<textarea id="${event.slug}-text" name="text" rows="3" maxlength="1000" required></textarea>
<button type="submit">שליחה</button><p role="status"></p></form></details>
</div>
${coverage(event)}
${articles(event, open)}
</article></main>`;
}

/** The address comes from a setting, because this code is public. */
export function aboutPage(href: Href, email: string): string {
  return `<main class="wrap page about"><h1>אודות תמונה מלאה</h1>
<p class="lead">תמונה מלאה מראה איך אותו אירוע מסופר בכל חלקי התקשורת בישראל. במקום להוסיף עוד גרסה אחת לסיפור, אנחנו מציגים זו לצד זו את הגרסאות של הימין, המרכז, השמאל, התקשורת החרדית והתקשורת הערבית, כדי שאפשר יהיה להשוות ביניהן ולגבש דעה עצמאית.</p>

<h2>למה הקמנו את האתר</h2>
<p>רובנו קוראים חדשות באתר אחד או שניים, ובדרך כלל באלה שקרובים להשקפת העולם שלנו. כל מערכת בוחרת על מה לדווח, מה להדגיש ובאילו מילים להשתמש. אלה החלטות עיתונאיות לגיטימיות, אבל מי שנחשף רק להן עלול לחשוב שזה כל הסיפור, ולהתקשות להבין איך אנשים אחרים הגיעו למסקנה הפוכה על אותו אירוע.</p>
<p>גם המודל העסקי משפיע. אתרים רבים מתפרנסים מפרסומות, וכשההכנסה תלויה במספר הלחיצות נוצר תמריץ לכותרות שמעוררות כעס, פחד או סקרנות. אנחנו מאמינים שכותרות כאלה, יום אחרי יום, מקצינות את השיח ומרחיקות בין אנשים. האתר הזה נבנה כדי להציע דרך אחרת לקרוא חדשות: עניינית, רגועה ורחבה יותר.</p>

<h2>איך האתר עובד</h2>
<ol><li><strong>איסוף.</strong> אנחנו עוקבים אחרי ${SOURCES.length + LINK_ONLY.length} אתרי חדשות בעברית ובערבית.</li>
<li><strong>קיבוץ.</strong> כתבות על אותו אירוע מרוכזות בעמוד אחד, תחת כותרת שמתארת מה קרה בלי לנקוט עמדה.</li>
<li><strong>סיכום.</strong> לכל קבוצה נכתב סיכום קצר של מה שפורסם בה. הניסוח הוא שלנו, בלי ציטוטים מהכתבות, אבל המונחים הם אלה שמקובלים באותה קבוצה. כך אפשר לראות לא רק מה כל צד מספר, אלא גם איך הוא מספר את זה.</li>
<li><strong>השוואה.</strong> פילוח הסיקור מראה אילו אתרים כתבו על האירוע וכמה כתבות פרסמה כל קבוצה. גם שתיקה היא מידע: קבוצה שלא מצאנו בה סיקור מופיעה באפור.</li>
<li><strong>קריאה במקור.</strong> בהמשך העמוד מופיעות כותרות הכתבות, עם שם האתר וקישור לכתבה המלאה. הסיכום הוא נקודת פתיחה, ולא תחליף לקריאה במקור.</li></ol>

<h2>העקרונות שלנו</h2>
<ul><li><strong>עצמאות.</strong> האתר אינו שייך למפלגה, לגוף פוליטי או לכלי תקשורת. אין בו פרסומות, והוא אינו מקבל תרומות.</li>
<li><strong>הוגנות.</strong> לכל קבוצה מוקצה אותו מקום בעמוד, והסיכום שנפתח ראשון מתחלף מאירוע לאירוע.</li>
<li><strong>ענייניות.</strong> הכותרות שלנו נועדו להסביר מה קרה, ולא לגרום ללחוץ.</li>
<li><strong>שקיפות.</strong> הסיווג של כל אתר גלוי לכולם, ומוסבר בעמוד <a href="${href('ratings')}">איך אנחנו מסווגים אתרים</a>.</li>
<li><strong>תיקון טעויות.</strong> כל דיווח על טעות נבדק. אם טעינו, נתקן את העמוד.</li></ul>

<h2>מה האתר לא עושה</h2>
<p>אנחנו לא קובעים מי צודק, ולא בודקים אם טענה שפורסמה היא נכונה. עובדה שכל הצדדים מדווחים עליה עדיין יכולה להתברר כשגויה, ודיווח שמופיע רק בצד אחד יכול להיות מדויק. התפקיד שלנו הוא להראות מה פורסם, ואת ההכרעה אנחנו משאירים לקוראים.</p>
<p>גם החלוקה לקבוצות היא הכללה. בכל אתר כותבים אנשים עם דעות שונות, והסיווג מתאר את קו המערכת או את הקהל של האתר, ולא בהכרח כל כתבה שמתפרסמת בו.</p>

<h2>השימוש בבינה מלאכותית</h2>
<p>את כותרות האירועים ואת הסיכומים כותבת בינה מלאכותית, על סמך הכותרות והתקצירים שהאתרים מפרסמים. לפני הפרסום כל סיכום עובר בדיקה אוטומטית מול המקורות שלו, וסיכום שלא תואם להם, או שמעתיק מהם משפטים, אינו מתפרסם. הבדיקה מקטינה את הסיכון לטעות אבל לא מבטלת אותו, ולכן בכל עמוד אירוע אפשר לדווח על טעות.</p>

<h2>יצירת קשר</h2>
<p>אנחנו קוראים כל פנייה. כדי שנוכל לטפל בה מהר, כדאי לכתוב:</p>
<ul><li><strong>טעות באתר:</strong> קישור לעמוד האירוע, מה לא נכון בו, ואם אפשר גם מקור שמראה זאת.</li>
<li><strong>ערעור על סיווג:</strong> שם אתר החדשות, הקבוצה שמתאימה לו יותר והסיבה.</li>
<li><strong>כלי תקשורת:</strong> שם האתר והבקשה, למשל לתקן, לשנות או להסיר תוכן שלכם שמופיע כאן.</li>
<li><strong>שאלות והצעות:</strong> כל דבר שיכול לשפר את האתר.</li></ul>
<p class="email"><a href="mailto:${esc(email)}" dir="ltr">${esc(email)}</a></p></main>`;
}

export function ratingsPage(): string {
  const groups = SLOTS.map(slot => `<section><h3>${SLOT_NAMES[slot]}</h3><p>${[...SOURCES, ...LINK_ONLY].filter(s => slotOf(s) === slot).sort((a, b) => byPopularity(a.id, b.id)).map(s => esc(s.name)).join(', ')}</p></section>`).join('\n');
  return `<main class="wrap page"><h1>איך אנחנו מסווגים אתרים</h1>
<p>כל אתר חדשות שייך לקבוצה אחת קבועה. הסיווג מתאר את קו המערכת של האתר או את הקהל שהוא פונה אליו. הוא לא ציון על איכות או על אמינות, והוא לא נקבע לפי כתבה בודדת.</p>
<p>הסיווג הוא החלטה של העורכים ולא מדידה. מי שחושב שטעינו יכול לערער, ואם נשנה סיווג נכתוב כאן מה השתנה ולמה.</p>
<div class="groups">${groups}</div>
<p>בכל קבוצה האתרים והכתבות מסודרים מהאתר הנצפה ביותר בישראל לפחות נצפה, לפי הדירוג של <a href="https://www.similarweb.com/">Similarweb</a> מהחודשים ספטמבר עד נובמבר 2026. המיקום של i24NEWS הוא הערכה, כי אין לו שם דירוג לישראל.</p>
<p>קבוצת מרכז-שמאל מופיעה בפילוח הסיקור וברשימת הכתבות. בסיכומים היא חלק מהמרכז.</p>
<p>את ${LINK_ONLY.map(s => esc(s.name)).join(', ')} אי אפשר לקרוא באופן אוטומטי. הכתבות שלהם מופיעות ברשימת הכתבות, אבל לא נכללות בסיכומים. כך גם הכתבות הפוליטיות של N12.</p>
<h2>איך שומרים על איזון</h2>
<ul><li>לכל קבוצה אותו מקום בעמוד. סיכום קצר יותר אומר שמצאנו פחות מידע אצלה.</li>
<li>הסיכום שנפתח ראשון מתחלף מאירוע לאירוע.</li>
<li>ברשימה של כל הכתבות מופיעה כתבה אחת מכל קבוצה בכל פעם, כדי שאף צד לא ימלא את ראש הרשימה.</li>
<li>הצבעים נועדו רק להבדיל בין הקבוצות, ואינם מייצגים מפלגות.</li>
<li>האחוזים בפילוח הם לפי מספר הכתבות. אתר שפרסם כמה כתבות על אותו אירוע נספר כמה פעמים.</li>
<li>כשקבוצה לא סיקרה אירוע, הכפתור שלה אפור. הכוונה היא רק לאתרים שברשימה הזאת.</li></ul></main>`;
}

export function loginPage(): string {
  return `<main class="login"><form data-login>${MARK}
<h1>תמונה מלאה</h1><p class="slogan">${SLOGAN}</p>
<p>איך כל צד בישראל מסקר את אותו אירוע. האתר פתוח כרגע למוזמנים בלבד.</p>
<label for="code">קוד הכניסה שקיבלת</label><input id="code" name="code" autocomplete="off" required>
<button type="submit">כניסה</button></form></main>`;
}
