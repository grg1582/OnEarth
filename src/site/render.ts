import { LEADERS } from '../cluster.ts';
import { FRONT_PAGES } from '../front-pages.ts';
import { APPROVED } from '../excerpt.ts';
import { BY_POPULARITY, GROUP_NAMES, LINK_ONLY, SLOT_NAMES, SOURCES, type Group, type Slot, type Source } from '../sources.ts';
import type { Card, Comparison, EventView, Listed, Past, Picture, Side, View } from './model.ts';

/** Right to left on the screen, so that "right" is on the right. The order says nothing about importance. */
export const ORDER: Group[] = ['right', 'center', 'left', 'haredi', 'arab'];

/** The sides of the coverage split, in the same direction. */
export const SLOTS: Slot[] = ['right', 'center-right', 'center', 'center-left', 'left', 'haredi', 'arab'];

const OUTLETS = new Map([...SOURCES, ...LINK_ONLY].map(s => [s.id, s]));

function slotOf(s: Source): Slot {
  return s.slot ?? s.group;
}

/** Maps a page name (home, timeline, archive, about, ratings, or an event's slug) to its address. */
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
 * A side's articles in the order they are shown. Every outlet's newest article comes first, from the most popular
 * outlet to the least, then every outlet's second article, and so on.
 */
function cardsOf(event: EventView, group: Group): Card[] {
  const seen: Record<string, number> = {};
  return [...event.sides[group]?.cards ?? []]
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
    .map(c => ({ c, turn: seen[c.sourceId] = (seen[c.sourceId] ?? 0) + 1 }))
    .sort((a, b) => a.turn - b.turn || byPopularity(a.c.sourceId, b.c.sourceId))
    .map(({ c }) => c);
}

/**
 * The side whose summary is open when the page loads: always the center. When the center has none, it is another
 * side, which changes from event to event so that none of them is always read first.
 */
export function openingGroup(event: EventView): Group | undefined {
  const covered = coveredGroups(event);
  const summarised = covered.filter(g => event.sides[g]!.points.length || event.sides[g]!.own);
  const from = summarised.length ? summarised : covered;
  if (from.includes('center')) return 'center';
  let sum = 0;
  for (const c of event.slug) sum += c.charCodeAt(0);
  return from[sum % from.length];
}

export const SLOGAN = 'לקרוא, להשוות, להחליט לבד';

/** A picture frame around one subject. It is black or white, so that it favours no side's colour. */
const MARK = '<svg class="mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M1.3 7.5V1.3H7.5M16.5 1.3H22.7V7.5M22.7 16.5V22.7H16.5M7.5 22.7H1.3V16.5"/><circle cx="12" cy="12" r="5.2"/></svg>';

/** Who writes the summaries. The name says AI, because this is the first place that tells it. */
const AI_NAME = 'תובנות מאת תמונה מלאה AI';
const BY_AI = `<p class="signed">${MARK}${AI_NAME}</p>`;

/** The line that ends an event's page. */
function madeBy(event: EventView): string {
  const sides = Object.values(event.sides);
  const written = sides.some(s => s.points.length && !s.own);
  if (!written && !event.comparison) return '';
  const except = sides.some(s => s.own) ? ', חוץ מסיכום שכתוב לידו "סוכם ע"י" ושם האתר' : '';
  return `<p class="meta made">${written ? 'הסיכומים נכתבו' : 'ההשוואה נכתבה'} בבינה מלאכותית, על בסיס כותרות ותקצירים של כתבות מהרשימה${written ? except : ''}.</p>`;
}

/** Who wrote a side's summary: the outlet itself, or AI. */
function signature({ own, points }: Side): string {
  if (own) return `<p class="signed"><a href="${safeUrl(own.url)}" data-out="${esc(own.sourceId)}">סוכם ע"י ${esc(outletName(own.sourceId))}</a></p>`;
  return points.length ? BY_AI : '<p class="signed"></p>';
}

const THEME_BUTTON = `<button class="theme" type="button" aria-label="מצב כהה" title="מצב כהה או בהיר"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="moon" d="M20 14.2A8.2 8.2 0 0 1 9.8 4 8.2 8.2 0 1 0 20 14.2Z"/><g class="sun"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2M12 19.4v2M2.6 12h2M19.4 12h2M5.4 5.4l1.4 1.4M17.2 17.2l1.4 1.4M5.4 18.6l1.4-1.4M17.2 6.8l1.4-1.4"/></g></svg></button>`;

export function header(href: Href): string {
  return `<div class="today"><div class="wrap"><p><span data-hebrew-date></span> <span data-gregorian-date></span></p>${THEME_BUTTON}</div></div>
<header class="top"><div class="wrap">
<a class="logo" href="${href('home')}">${MARK}<span>תמונה מלאה<small>${SLOGAN}</small></span></a>
<nav aria-label="על האתר"><a href="${href('about')}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.4v.2"/></svg>מידע על האתר</a>
<a href="${href('ratings')}">המקורות שלנו</a></nav>
</div></header>`;
}

export function footer(href: Href): string {
  return `<footer><p class="wrap"><a href="${href('about')}">אודות ויצירת קשר</a> <a href="${href('ratings')}">המקורות שלנו</a> <a href="${href('copyright')}">זכויות יוצרים</a></p></footer>`;
}

// Drawn and not written, because a letter sits at a different height in each phone's font.
const INFO = '<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><circle cx="14" cy="14" r="13" fill="#000" fill-opacity=".55" stroke="#fff" stroke-width="1.5"/><circle cx="14" cy="8.6" r="1.7" fill="#fff"/><path d="M14 12.6v7.6" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>';

function credit(p: Picture): string {
  return `תמונת ארכיון${p.part ? ' (חתוכה)' : ''}: <a href="${safeUrl(p.page)}">${esc(p.author)}, Wikimedia Commons</a>, ברישיון <a href="${safeUrl(p.licenseUrl)}">${esc(p.license)}</a>`;
}

function picture(p: Picture | undefined): string {
  return p ? `<img src="${esc(p.src)}" alt="${esc(p.alt)}" loading="lazy">` : '';
}

/** The first event's picture. A phone gets a tall one. */
function leadPicture(p: Picture | undefined): string {
  if (!p) return '';
  const { wide, tall } = p.lead ?? { wide: p.src, tall: p.src };
  return `<picture><source media="(min-width: 560px)" srcset="${esc(wide)}"><img src="${esc(tall)}" alt="${esc(p.alt)}" fetchpriority="high"></picture>`;
}

export function listed(e: EventView): Listed {
  const { slug, title, topic, updatedAt } = e;
  const { focus, lead, ...picture } = e.picture ?? {} as Picture;
  return { slug, title, topic, updatedAt, ...(e.picture && { picture }), ...shares(e), outlets: countSources(e) };
}

function listItem(e: Listed, heading: 'h2' | 'h3', href: Href): string {
  return `<li data-topic="${topicOf(e)}"><a href="${href(e.slug)}"><div>
<p class="meta">${esc(e.topic)}, ${time(e.updatedAt)}</p>
<${heading}>${esc(e.title)}</${heading}>
<p class="coverage">${miniBar(e.share)}<span>${e.leaders.length ? `${leading(e.share, e.leaders)}, ` : ''}${countOutlets(e.outlets)}</span></p>
</div>${picture(e.picture)}</a></li>`;
}

/** The buttons above a list. Foreign affairs have no button of their own, because their topic is always "security and foreign". */
const TOPIC_BUTTONS = ['פוליטיקה', 'ביטחון', 'כלכלה', 'משפט', 'חברה'];
const topicOf = ({ topic }: { topic: string }) => TOPIC_BUTTONS.find(t => topic.startsWith(t)) ?? '';

/** Only the topics that the list has. topics.js does the filtering. */
function topics(events: { topic: string }[]): string {
  const found = TOPIC_BUTTONS.filter(t => events.some(e => topicOf(e) === t));
  if (found.length < 2) return '';
  return `<div class="topics" role="group" aria-label="סינון לפי נושא">${['', ...found].map(t =>
    `<button type="button" data-show-topic="${t}" aria-pressed="${!t}">${t || 'הכל'}</button>`).join('')}</div>`;
}

const archiveLink = (href: Href) => `<a class="older" href="${href('archive')}">אירועים מימים קודמים</a>`;

export function home(events: EventView[], href: Href, hasArchive = false): string {
  const items = events.map((e, i) => {
    const { share } = shares(e);
    if (i === 0) {
      return `<li class="lead" data-topic="${topicOf(e)}"><a href="${href(e.slug)}">${leadPicture(e.picture)}
<div><h2>${esc(e.title)}</h2>${bar(share)}</div></a>
${e.picture ? `<details class="credit"><summary aria-label="פרטי התמונה">${INFO}</summary><p>${credit(e.picture)}</p></details>` : ''}</li>`;
    }
    return listItem(listed(e), 'h2', href);
  }).join('\n');
  return `<main class="wrap home"><h1 class="unseen">תמונה מלאה, האירועים המרכזיים</h1>${views('home', href)}${topics(events)}<ol class="events">${items}</ol>
${hasArchive ? archiveLink(href) : ''}${credits(events)}</main>`;
}

/** The two orders of the same events. */
function views(open: 'home' | 'timeline', href: Href): string {
  const link = (page: 'home' | 'timeline', name: string) => `<a href="${href(page)}"${page === open ? ' aria-current="page"' : ''}>${name}</a>`;
  return `<nav class="views" aria-label="סדר האירועים">${link('home', 'מובילים')}${link('timeline', 'ציר זמן')}</nav>`;
}

function credits(events: { picture?: Picture }[]): string {
  const pictures = events.flatMap(e => e.picture ? [`<li>${esc(e.picture.alt)}. ${credit(e.picture)}</li>`] : []);
  return pictures.length ? `<details class="credits"><summary>קרדיט לתמונות</summary><ul>${pictures.join('')}</ul></details>` : '';
}

const israel = (iso: string, locale: string, format: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Jerusalem', ...format }).format(new Date(iso));
const dayOf = (iso: string) => israel(iso, 'en-CA', {});
const dayName = (iso: string) => esc(israel(iso, 'he-IL', { weekday: 'long', day: 'numeric', month: 'long' }));

/** One outlet's time can be wrong, or belong to an earlier version of the article, so an event starts with its third outlet. */
const OUTLETS_TO_START = 3;

/** When the third outlet reported, from articles in the order of their times. */
function start(cards: { sourceId: string; publishedAt: string }[]): string | undefined {
  const outlets = new Set<string>();
  return cards.find(c => outlets.add(c.sourceId).size === OUTLETS_TO_START)?.publishedAt;
}

/**
 * An event's place on the timeline: the last day on which three outlets reported on it, at the time of the third.
 * `since` is the time it started, when that was on an earlier day. An outlet that cannot be read has no times.
 */
export function placeInTime(event: EventView): { at: string; since?: string } | undefined {
  const cards = coveredGroups(event).flatMap(g => event.sides[g]!.cards)
    .flatMap(({ sourceId, publishedAt }) => publishedAt ? [{ sourceId, publishedAt }] : [])
    .sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
  const first = start(cards) ?? cards[0]?.publishedAt;
  if (!first) return undefined;
  const days = [...new Set(cards.map(c => dayOf(c.publishedAt)))].reverse();
  const at = days.map(day => start(cards.filter(c => dayOf(c.publishedAt) === day))).find(Boolean) ?? first;
  return { at, ...(dayOf(first) < dayOf(at) && { since: first }) };
}

/** The events of the home page by the time they were reported, the newest first. */
export function timeline(events: EventView[], href: Href, hasArchive = false): string {
  const placed = events.flatMap(e => { const place = placeInTime(e); return place ? [{ e, ...place }] : []; })
    .sort((a, b) => b.at.localeCompare(a.at));
  const days = [...new Set(placed.map(p => dayOf(p.at)))].map(day => {
    const items = placed.filter(p => dayOf(p.at) === day);
    // The full date and not "today", because the page stays the same after midnight until the next update.
    return `<section class="day"><h2>${dayName(items[0]!.at)}</h2>
<ol class="timeline">${items.map(({ e, at, since }) => `<li data-topic="${topicOf(e)}"><time datetime="${esc(at)}">${israel(at, 'he-IL', { hour: '2-digit', minute: '2-digit' })}</time>
<a href="${href(e.slug)}"><div><h3>${esc(e.title)}</h3>
<p class="coverage">${miniBar(shares(e).share)}<span>${countOutlets(countSources(e))}</span></p>
${since ? `<p class="meta">התחיל ב${esc(israel(since, 'he-IL', { weekday: 'long' }))}</p>` : ''}</div>${picture(e.picture)}</a></li>`).join('\n')}</ol></section>`;
  }).join('\n');
  return `<main class="wrap home"><h1 class="unseen">תמונה מלאה, ציר הזמן של האירועים המרכזיים</h1>${views('timeline', href)}${topics(events)}${days}
${hasArchive ? archiveLink(href) : ''}${credits(events)}</main>`;
}

/** The events that have left the home page, by the day of their last article. */
export function archivePage(events: Past[], href: Href): string {
  const inOrder = [...events].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const days = [...new Set(inOrder.map(e => dayOf(e.updatedAt)))].map(day => {
    const items = inOrder.filter(e => dayOf(e.updatedAt) === day);
    return `<section class="day"><h2>${dayName(items[0]!.updatedAt)}</h2><ol class="events">${items.map(e => listItem(e, 'h3', href)).join('\n')}</ol></section>`;
  }).join('\n');
  return `<main class="wrap home archive">${back(href)}<h1>ארכיון</h1>
<input type="search" aria-label="חיפוש בארכיון" placeholder="חיפוש בארכיון" data-search-events>
${topics(events)}${days}
<p class="empty" hidden>לא נמצאו אירועים.</p>
${credits(inOrder)}</main>`;
}

function outletName(id: string): string {
  return OUTLETS.get(id)?.name ?? id;
}

function icon(id: string): string {
  const name = esc(outletName(id));
  return `<span class="src src-${esc(id)}" role="img" aria-label="${name}" title="${name}">${name}</span>`;
}

/** Whole percentages. Equal parts always get equal percentages, so the total can be 99 or 101. */
export function percentages(parts: number[]): number[] {
  const total = parts.reduce((a, b) => a + b, 0);
  return parts.map(n => (n ? Math.max(1, Math.round((n * 100) / total)) : 0));
}

/** What each side counts in the coverage split. The rest is divided evenly between the right, the center and the left. */
const SHARE_WEIGHT: Record<Group, number> = { right: 65 / 3, center: 65 / 3, left: 65 / 3, haredi: 15, arab: 20 };

/**
 * What outlets of one side add to the split: the part that they are of all the side's outlets, times the side's weight,
 * so that a side does not get more because it has more of them. Outlets that are `uncounted` are in neither number.
 */
function reach(group: Group, sourceIds: string[]): number {
  const counted = [...OUTLETS.values()].filter(s => s.group === group && !s.uncounted);
  return (counted.filter(s => sourceIds.includes(s.id)).length / counted.length) * SHARE_WEIGHT[group];
}

/** Each side's share of the coverage. `leaders` are the sides with the most: more than one in a tie. */
function shares(event: EventView): { share: Record<Group, number>; leaders: Group[] } {
  const whole = percentages(ORDER.map(g => reach(g, (event.sides[g]?.cards ?? []).map(c => c.sourceId))));
  const most = Math.max(...whole);
  return {
    share: Object.fromEntries(ORDER.map((g, i) => [g, whole[i]!])) as Record<Group, number>,
    leaders: most ? ORDER.filter((_, i) => whole[i] === most) : [],
  };
}

/** "א", "א וב" or "א, ב וג". */
function list(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ו${/^\w/.test(words.at(-1)!) ? '-' : ''}${words.at(-1)}`;
}

/** For example "33% ימין", or in a tie "33% שמאל, 33% ערבי". */
function leading(share: Record<Group, number>, leaders: Group[]): string {
  return leaders.map(g => `<span>${share[g]}% ${GROUP_NAMES[g]}</span>`).join(', ');
}

function countSources(event: EventView): number {
  return new Set(coveredGroups(event).flatMap(g => event.sides[g]!.cards.map(c => c.sourceId))).size;
}

function countOutlets(sources: number): string {
  return sources === 1 ? 'מקור אחד' : `${sources} מקורות`;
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

/** The most circles in a column. When there are more outlets, the last circle says how many are not shown. */
const COLUMN_MAX = 6;

function column(ids: string[]): string {
  if (ids.length <= COLUMN_MAX) return ids.map(icon).join('');
  const shown = ids.slice(0, COLUMN_MAX - 1);
  return `${shown.map(icon).join('')}<span class="src more">+${ids.length - shown.length}</span>`;
}

/**
 * Beside the summary: how many outlets covered the event, and how the coverage is split between the sides.
 * Only the split itself shows center-right and center-left apart. On a phone it starts as one bar with the five
 * sides, and coverage.js opens the rest.
 */
function coverage(event: EventView, href: Href): string {
  const { share, leaders } = shares(event);
  const cards = ORDER.flatMap(group => cardsOf(event, group).map(c => ({ id: c.sourceId, group, slot: slotOf(OUTLETS.get(c.sourceId)!) })));
  const outlets = (at: typeof cards) => [...new Set(at.map(c => c.id))];
  const inSlot = SLOTS.map(slot => cards.filter(c => c.slot === slot));
  const slotShare = percentages(inSlot.map(at => (at[0] ? reach(at[0].group, at.map(c => c.id)) : 0)));
  const rows: [string, string | number][] = [
    ['סך כל מקורות החדשות', countSources(event)],
    ...ORDER.map((g): [string, number] => [GROUP_NAMES[g], outlets(cards.filter(c => c.group === g)).length]),
    ['עדכון אחרון', time(event.updatedAt)],
    ['פילוח הסיקור', leading(share, leaders)],
  ];
  const from = list(leaders.map(s => FROM[s]));
  const line = !leaders.length ? 'האירוע סוקר רק באתרים שלא נכללים באחוזים' : leaders.length === 1 ? `הסיקור הרחב ביותר הוא ${from}, ${share[leaders[0]!]}%` : `הסיקור הרחב ביותר הוא ${from}, במידה שווה`;
  const segments = SLOTS.map((s, i) => slotShare[i]
    ? `<span class="c-${s}" style="flex-grow:${slotShare[i]}" title="${SLOT_NAMES[s]}">${slotShare[i]}%</span>` : '').join('');
  const columns = SLOTS.map((s, i) =>
    `<li class="${inSlot[i]!.length ? `c-${s}` : 'none'}"><div><p>${column(outlets(inSlot[i]!))}</p></div>${SLOT_NAMES[s]}</li>`).join('');
  return `<aside class="coverage-side" data-coverage><section class="details"><h2>פרטי הסיקור</h2>
<dl>${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl></section>
<section class="split"><div class="title"><h2>פילוח הסיקור</h2>
<a href="${href('ratings')}" aria-label="המקורות שלנו"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 19 5 5M5 14V5H14"/></svg></a>
<button type="button" data-open aria-expanded="false" aria-label="כל פרטי הסיקור"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16l-8 9z"/></svg></button></div><p>${line}</p>
<div class="only-sides">${bar(share)}</div><div class="bar slots">${segments}</div><ul class="columns">${columns}</ul></section></aside>`;
}

function card(c: Card, group: Group): string {
  const meta = [
    c.publishedAt ? time(c.publishedAt) : '',
    c.translated ? 'תורגם מערבית' : '',
    c.publishedAt ? '' : c.headlineUsed ? 'בסיכום נכללה רק הכותרת' : 'לא נכללה בסיכום',
  ].filter(Boolean).join(', ');
  return `<li data-group="${group}" data-source="${esc(c.sourceId)}"><a href="${safeUrl(c.url)}" data-out="${esc(c.sourceId)}" target="_blank" rel="noopener">
<p class="by">${icon(c.sourceId)}<strong>${esc(outletName(c.sourceId))}</strong><span class="side c-${group}">${GROUP_NAMES[group]}</span></p>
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
  const cards = Object.fromEntries(ORDER.map(g => [g, cardsOf(event, g)])) as Record<Group, Card[]>;
  const from = open ? ORDER.indexOf(open) : 0;
  const turns = [...ORDER.slice(from), ...ORDER.slice(0, from)];
  const longest = Math.max(...ORDER.map(g => cards[g].length));
  const all = Array.from({ length: longest }, (_, i) => turns.flatMap(group => cards[group].slice(i, i + 1).map(c => ({ c, group })))).flat();
  const tabs = ORDER.map(g => {
    const n = cards[g].length;
    return `<button type="button" data-show="${g}" aria-pressed="false"${n ? '' : ' disabled'}>${GROUP_NAMES[g]} <small>${n}</small></button>`;
  }).join('');
  const outlets = ORDER.flatMap(g => [...new Set(cards[g].map(c => c.sourceId))]);
  const slug = esc(event.slug);
  return `<section class="articles" data-articles><div class="head"><h2>${countArticles(all.length)}</h2>
<div class="tools"><button type="button" data-toggle="${slug}-search" aria-expanded="false" aria-controls="${slug}-search" aria-label="חיפוש בכתבות"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg></button>
<button type="button" data-toggle="${slug}-outlets" aria-expanded="false" aria-controls="${slug}-outlets" aria-label="סינון לפי ערוץ"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18M6 12h12M9 17h6"/></svg></button></div>
<div class="filter"><button type="button" data-show="" aria-pressed="true">הכל</button>${tabs}</div></div>
<div id="${slug}-search" class="extra" hidden><input type="search" aria-label="חיפוש בכתבות" placeholder="חיפוש בכתבות" data-search></div>
<div id="${slug}-outlets" class="extra outlets" hidden>${outlets.map(o => `<button type="button" data-outlet="${esc(o)}" aria-pressed="false">${esc(outletName(o))}</button>`).join('')}</div>
<ul class="cards">${all.map(({ c, group }) => card(c, group)).join('\n')}</ul><p class="empty" hidden>אין כתבות שמתאימות לסינון.</p>
<button type="button" class="more-articles" data-more hidden>עוד כתבות</button>
${madeBy(event)}</section>`;
}

/** How wide each side's coverage is, in words. It is counted and not written by the editor, so it is always up to date. */
function amounts(event: EventView): string {
  const { share, leaders } = shares(event);
  const covered = coveredGroups(event);
  // A side can be covered only by outlets that the percentages leave out.
  const counted = covered.filter(g => share[g]);
  const uncounted = covered.filter(g => !share[g]);
  const least = Math.min(...counted.map(g => share[g]));
  const names = (groups: Group[]) => list(groups.map(g => FROM[g]));
  const count = `${countArticles(covered.reduce((n, g) => n + event.sides[g]!.cards.length, 0))} מ${countSources(event) === 1 ? 'אתר אחד' : `-${countSources(event)} אתרים`}`;
  const missing = ORDER.filter(g => !covered.includes(g));
  const most = leaders[0] && share[leaders[0]];
  return `נמצאו ${count}.${!most ? '' : least === most
    ? ` ${uncounted.length ? 'לשאר הצדדים' : 'לכל הצדדים'} שסיקרו יש אותו חלק, ${most}%.`
    : ` הסיקור הרחב ביותר הוא ${names(leaders)} (${most}%), והמצומצם ביותר ${names(counted.filter(g => share[g] === least))} (${least}%).`}${uncounted.length ? ` הסיקור ${names(uncounted)} הוא רק מאתרים שלא נכללים באחוזים.` : ''}${missing.length ? ` לא נמצא סיקור ${names(missing)}.` : ''}`;
}

function comparison(event: EventView, { overview, shared, differences }: Comparison): string {
  const row = ({ sides, text }: View) =>
    `<div><dt>${ORDER.filter(g => sides.includes(g)).map(g => `<span class="side c-${g}">${GROUP_NAMES[g]}</span>`).join(' ')}</dt><dd>${esc(text)}</dd></div>`;
  // The sides keep one order in every subject.
  const first = (v: View) => Math.min(...v.sides.map(g => ORDER.indexOf(g)));
  const inOrder = (views: View[]) => [...views].sort((a, b) => first(a) - first(b));
  return `<ul>${overview.map(p => `<li>${esc(p)}</li>`).join('')}<li><strong>היקף הסיקור:</strong> ${amounts(event)}</li></ul>
<div class="comparison">${shared ? `<dl class="shared">${row(shared)}</dl>` : ''}
${differences.map(({ subject, views }, i) => `<details${i ? '' : ' open'}><summary><h3>${esc(subject)}</h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><dl>${inOrder(views).map(row).join('')}</dl></details>`).join('\n')}</div>`;
}

export function eventPage(event: EventView, href: Href): string {
  const covered = coveredGroups(event);
  const open = openingGroup(event);
  const id = (g: Group) => `${event.slug}-${g}`;

  const tabs = ORDER.map(g => event.sides[g]?.cards.length
    ? `<button type="button" role="tab" class="c-${g}" data-side="${g}" id="${id(g)}-tab" aria-controls="${id(g)}" aria-selected="${g === open}" tabindex="${g === open ? 0 : -1}">${GROUP_NAMES[g]}</button>`
    : `<button type="button" role="tab" aria-selected="false" aria-label="${GROUP_NAMES[g]}, אין סיקור" disabled>${GROUP_NAMES[g]}</button>`).join('')
    + (event.comparison ? `<button type="button" role="tab" class="all" id="${event.slug}-all-tab" aria-controls="${event.slug}-all" aria-selected="false" tabindex="-1">השוואת הטיות</button>` : '');

  const panels = covered.map(g => {
    const { points, own } = event.sides[g]!;
    const body = own ? `<p data-quote>${esc(own.text)}</p>` : points.length
      ? `<ul>${points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`
      : '<p>אין כרגע סיכום לקבוצה הזאת. הכותרות שלה מופיעות בהמשך העמוד.</p>';
    return `<div role="tabpanel" id="${id(g)}" aria-labelledby="${id(g)}-tab"${g === open ? '' : ' hidden'}>${body}${signature(event.sides[g]!)}</div>`;
  }).join('\n');

  return `<main class="wrap"><article class="event"><div class="story">${back(href)}
<p class="meta">${esc(event.topic)}, עודכן ${time(event.updatedAt)}</p>
<h1>${esc(event.title)}</h1>
${event.later ? `<p class="later">התפתחות חדשה: <a href="${href(event.later.slug)}">${esc(event.later.title)}</a></p>\n` : ''}<div class="sides"><div class="tabs" role="tablist" aria-label="סיכום לפי קבוצה">${tabs}</div>
${panels}
${event.comparison ? `<div role="tabpanel" id="${event.slug}-all" aria-labelledby="${event.slug}-all-tab" hidden>${comparison(event, event.comparison)}${BY_AI}</div>` : ''}</div>
<details class="report"><summary>מצאת טעות?</summary>
<form data-report="${esc(event.slug)}"><label for="${event.slug}-text">מה לא נכון בעמוד?</label>
<textarea id="${event.slug}-text" name="text" rows="3" maxlength="1000" required></textarea>
<button type="submit">שליחה</button><p role="status"></p></form></details>
${event.earlier ? `<div class="earlier"><h2>מה קדם לאירוע</h2><ul>${event.earlier.map(e => `<li><a href="${href(e.slug)}">${esc(e.title)}</a></li>`).join('')}</ul></div>\n` : ''}</div>
${coverage(event, href)}
${articles(event, open)}
</article></main>`;
}

const LEADER_NAMES = new Intl.ListFormat('he').format(Object.values(LEADERS).flat().map(outletName));
const FRONT_NAMES = new Intl.ListFormat('he').format(FRONT_PAGES.map(p => outletName(p.sourceId)));

function back(href: Href): string {
  return `<a class="back" href="${href('home')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>חזרה לעמוד הראשי</a>`;
}

/** The parts that a reader is most likely to look for. */
const ABOUT_PARTS = [['how', 'איך זה עובד'], ['principles', 'עקרונות'], ['ai', 'בינה מלאכותית'], ['privacy', 'פרטיות'], ['contact', 'יצירת קשר']] as const;

/** The address comes from a setting, because this code is public. */
export function aboutPage(href: Href, email: string): string {
  return `<main class="wrap page about">${back(href)}<header><h1>אודות תמונה מלאה</h1>
<p class="lead"><span>חדשות מ-${SOURCES.length + LINK_ONLY.length} כלי תקשורת בישראל, במקום אחד.</span>
<span>כל אירוע מוצג מכמה זוויות: ימין, מרכז, שמאל, חרדים וערבים.</span>
<span>קוראים, משווים ומחליטים לבד.</span></p>
<div class="bar" aria-hidden="true">${ORDER.map(g => `<span class="c-${g}">${GROUP_NAMES[g]}</span>`).join('')}</div>
<nav class="jump" aria-label="בעמוד הזה">${ABOUT_PARTS.map(([id, name]) => `<a href="#${id}">${name}</a>`).join('')}</nav></header>

<section id="why"><h2>למה הקמתי את האתר</h2>
<p>רובנו קוראים חדשות באתר אחד או שניים, ובדרך כלל באלה שקרובים להשקפת העולם שלנו. כל מערכת בוחרת על מה לדווח, מה להדגיש ובאילו מילים להשתמש. אלה החלטות עיתונאיות לגיטימיות, אבל מי שנחשף רק להן עלול לחשוב שזה כל הסיפור, ולהתקשות להבין איך אנשים אחרים הגיעו למסקנה הפוכה על אותו אירוע.</p>
<p>גם המודל העסקי משפיע. אתרים רבים מתפרנסים מפרסומות, וכשההכנסה תלויה במספר הלחיצות נוצר תמריץ לכותרות שמעוררות כעס, פחד או סקרנות. אני מאמין שכותרות כאלה, יום אחרי יום, מקצינות את השיח ומרחיקות בין אנשים. האתר הזה נבנה כדי להציע דרך אחרת לקרוא חדשות: עניינית, רגועה ורחבה יותר.</p>
</section>

<section id="how"><h2>איך האתר עובד</h2>
<ol class="steps"><li><h3>איסוף</h3><p>האתר עוקב אחרי ${SOURCES.length + LINK_ONLY.length} אתרי חדשות בעברית ובערבית.</p></li>
<li><h3>קיבוץ</h3><p>כתבות על אותו אירוע מרוכזות בעמוד אחד, תחת כותרת שמתארת מה קרה בלי לנקוט עמדה.</p></li>
<li><h3>סדר</h3><p>בעמוד הראשי הסדר נקבע לפי שלושה דברים: כמה גבוה האירוע מופיע בעמודי הבית של ${FRONT_NAMES}, כמה מהאתרים בכל צד כתבו עליו, וכמה האירוע והדיווחים עליו חדשים. אירוע שנמצא בראש עמוד הבית של ${LEADER_NAMES} מקבל משקל נוסף, שלא יורד עם הזמן כל עוד הוא שם. לכל צד אותו משקל, מלבד הצד החרדי, שמקבל חצי, כי הקהל שלו קטן יותר. בתוך הימין, אתר נצפה יותר מקבל משקל גבוה יותר. האירוע הראשון הוא תמיד אירוע שיש עליו כתבות מימין, ממרכז ומשמאל. בציר הזמן אותם אירועים מסודרים לפי השעה שבה אתר שלישי דיווח עליהם.</p></li>
<li><h3>סיכום</h3><p>לכל קבוצה נכתב סיכום קצר של מה שפורסם בה. הניסוח הוא שלי, בלי ציטוטים מהכתבות, אבל המונחים הם אלה שמקובלים באותה קבוצה.${APPROVED.size ? ' כשיש בקבוצה כתבה אחת בלבד, יכול להופיע במקומו התקציר שהאתר עצמו פרסם, עם שם האתר וקישור לכתבה.' : ''} כך אפשר לראות לא רק מה כל צד מספר, אלא גם איך הוא מספר את זה.</p></li>
<li><h3>השוואה</h3><p>פילוח הסיקור מראה אילו אתרים כתבו על האירוע, ומה החלק של כל צד בסיקור. גם שתיקה היא מידע: קבוצה שלא נמצא בה סיקור מופיעה באפור. ליד חמשת הסיכומים נמצאת לשונית של השוואה, שמראה מה משותף לצדדים ובמה הם נבדלים, לפי הסיכומים, הכותרות והיקף הסיקור.</p></li>
<li><h3>קריאה במקור</h3><p>בהמשך העמוד מופיעות כותרות הכתבות, עם שם האתר וקישור לכתבה המלאה. הסיכום הוא נקודת פתיחה, ולא תחליף לקריאה במקור.</p></li></ol>
</section>

<section id="principles"><h2>העקרונות של האתר</h2>
<ul class="tiles"><li><h3>עצמאות</h3><p>האתר אינו שייך למפלגה, לגוף פוליטי או לכלי תקשורת. אין בו פרסומות, והוא אינו מקבל תרומות.</p></li>
<li><h3>הוגנות</h3><p>לכל קבוצה מוקצה אותו מקום בעמוד, וכל אירוע נפתח בסיכום של המרכז.</p></li>
<li><h3>ענייניות</h3><p>הכותרות באתר נועדו להסביר מה קרה, ולא לגרום ללחוץ.</p></li>
<li><h3>שקיפות</h3><p>הסיווג של כל אתר גלוי לכולם, ומוסבר בעמוד "<a href="${href('ratings')}">המקורות שלנו</a>".</p></li>
<li><h3>תיקון טעויות</h3><p>כל דיווח על טעות נבדק. אם נפלה טעות, העמוד יתוקן.</p></li></ul>
</section>

<section id="limits"><h2>מה האתר לא עושה</h2>
<p>האתר לא קובע מי צודק, ולא בודק אם טענה שפורסמה היא נכונה. עובדה שכל הצדדים מדווחים עליה עדיין יכולה להתברר כשגויה, ודיווח שמופיע רק בצד אחד יכול להיות מדויק. התפקיד שלו הוא להראות מה פורסם, ואת ההכרעה הוא משאיר לקוראים.</p>
<p>גם החלוקה לקבוצות היא הכללה. בכל אתר כותבים אנשים עם דעות שונות, והסיווג מתאר את קו המערכת או את הקהל של האתר, ולא בהכרח כל כתבה שמתפרסמת בו.</p>
</section>

<section id="ai" class="box"><h2>השימוש בבינה מלאכותית</h2>
<p>את כותרות האירועים, הסיכומים וההשוואות כותבת בינה מלאכותית, על סמך הכותרות והתקצירים שהאתרים מפרסמים.${APPROVED.size ? ' תקציר שכתב אתר החדשות עצמו מופיע מילה במילה, ולידו כתוב מי סיכם.' : ''} לפני הפרסום כל סיכום שכתבה הבינה המלאכותית עובר בדיקה אוטומטית מול המקורות שלו, וסיכום שלא תואם להם, או שמעתיק מהם משפטים, אינו מתפרסם. הבדיקה מקטינה את הסיכון לטעות אבל לא מבטלת אותו, ולכן בכל עמוד אירוע אפשר לדווח על טעות.</p>
</section>

<section id="privacy" class="box"><h2>פרטיות</h2>
<p>האתר לא מבקש שם או כתובת מייל, ולא שומר מי קרא מה. הדפדפן זוכר שהוקלד קוד כניסה, אם נבחר מצב כהה או בהיר, ובאילו ימים בחודש האחרון האתר נפתח בו. כך אפשר לספור כמה אנשים חוזרים לאתר בלי לדעת מי הם. האתר סופר גם כמה פעמים נפתח כל עמוד, באילו שעות, אם נכנסו מטלפון או ממחשב ובאיזה קוד כניסה, וגם כמה פעמים נכנסו מכאן לכתבות של כל אתר חדשות. הוא לא שומר מי עשה זאת.</p>
<p>מדיווח על טעות נשמרים הטקסט, העמוד והשעה בלבד. בפנייה על זכויות יוצרים נשמרים גם השם והמייל שנכתבו בטופס, כדי שאפשר יהיה להשיב. הם לא מתפרסמים.</p>
</section>

<section id="contact"><h2>יצירת קשר</h2>
<p class="email"><a href="mailto:${esc(email)}" dir="ltr">${esc(email)}</a></p>
<p>כל פנייה נקראת. כדי שאפשר יהיה לטפל בה מהר, כדאי לכתוב:</p>
<ul class="tiles"><li><h3>טעות באתר</h3><p>קישור לעמוד האירוע, מה לא נכון בו, ואם אפשר גם מקור שמראה זאת.</p></li>
<li><h3>ערעור על סיווג</h3><p>שם אתר החדשות, הקבוצה שמתאימה לו יותר והסיבה.</p></li>
<li><h3>כלי תקשורת</h3><p>שם האתר והבקשה, למשל לתקן, לשנות או להסיר תוכן שלכם שמופיע כאן. לפנייה על זכויות יש <a href="${href('copyright')}">טופס מיוחד</a>.</p></li>
<li><h3>שאלות והצעות</h3><p>כל דבר שיכול לשפר את האתר.</p></li></ul></section></main>`;
}

/** Open without the entry code, because the owner of a text or a picture may have none. */
export function copyrightPage(href: Href, email: string): string {
  return `<main class="wrap page about">${back(href)}<header><h1>דיווח על הפרת זכויות יוצרים</h1>
<p class="lead">מופיע באתר תוכן שלך בלי אישור? אפשר לבקש כאן לתקן אותו או להסיר אותו.</p></header>
<form class="claim" data-claim>
<label for="claim-name">שם מלא</label><input id="claim-name" name="name" maxlength="100" autocomplete="name" required>
<label for="claim-owner">בעל הזכויות, למשל שם אתר החדשות</label><input id="claim-owner" name="owner" maxlength="100" autocomplete="organization" required>
<label for="claim-email">מייל לתשובה</label><input id="claim-email" name="email" type="email" maxlength="200" autocomplete="email" dir="ltr" required>
<label for="claim-link">קישור לעמוד באתר שלנו, או כותרת האירוע</label><input id="claim-link" name="link" maxlength="500" dir="auto" required>
<label for="claim-text">מה התוכן שלך, איפה הוא פורסם במקור, ומה הבקשה</label><textarea id="claim-text" name="text" rows="6" maxlength="3000" required></textarea>
<label class="check"><input type="checkbox" name="sure" required> <span>המידע נכון, והזכויות שייכות לי או שיש לי הרשאה לפנות בשם בעל הזכויות.</span></label>
<button type="submit">שליחה</button><p role="status"></p></form>
<section><h2>מה קורה אחרי השליחה</h2>
<p>הפנייה נשמרת ומגיעה לעורך, והתשובה תישלח למייל שנכתב בטופס. הפרטים ישמשו רק לטיפול בפנייה ולא יתפרסמו.</p>
<p>אפשר גם לכתוב ישירות ל-<a href="mailto:${esc(email)}" dir="ltr">${esc(email)}</a>.</p></section></main>`;
}

/** One group's outlets, each with its logo. The name is written beside it, so a screen reader skips the logo. */
function outletGroup(slot: Slot): string {
  const sources = [...SOURCES, ...LINK_ONLY].filter(s => slotOf(s) === slot).sort((a, b) => byPopularity(a.id, b.id));
  return `<section class="c-${slot}"><h3>${SLOT_NAMES[slot]} <span>${sources.length}</span></h3>
<ul>${sources.map(s => `<li><span class="src src-${esc(s.id)}" aria-hidden="true">${esc(s.name)}</span>${esc(s.name)}</li>`).join('')}</ul></section>`;
}

export function ratingsPage(href: Href): string {
  const uncounted = (why: Source['uncounted']) => list([...OUTLETS.values()].filter(s => s.uncounted === why).map(s => esc(s.name)));
  return `<main class="wrap page about ratings">${back(href)}<header><h1>המקורות שלנו</h1>
<p class="lead">כל אתר חדשות שייך לקבוצה אחת קבועה. הסיווג מתאר את קו המערכת של האתר או את הקהל שהוא פונה אליו. הוא לא ציון על איכות או על אמינות, והוא לא נקבע לפי כתבה בודדת.</p></header>
<div class="groups">${SLOTS.map(outletGroup).join('\n')}</div>
<section class="box"><h2>מי קובע את הסיווג</h2>
<p>הסיווג הוא החלטה של העורך ולא מדידה. מי שחושב שנפלה טעות יכול לערער, ואם סיווג ישתנה, ייכתב כאן מה השתנה ולמה.</p></section>

<section><h2>איך לקרוא את הרשימה</h2>
<ul class="tiles"><li><h3>סדר האתרים</h3><p>בכל קבוצה האתרים והכתבות מסודרים מהאתר הנצפה ביותר בישראל לפחות נצפה, לפי נתוני צפייה מהחודשים ספטמבר עד נובמבר 2026.</p></li>
<li><h3>מרכז-ימין ומרכז-שמאל</h3><p>מרכז-ימין ומרכז-שמאל מופיעים בנפרד רק בפילוח הסיקור. בסיכומים, ברשימת הכתבות ובאחוזים של כל צד, מרכז-ימין נספר עם הימין ומרכז-שמאל נספר עם השמאל.</p></li>
<li><h3>אתרים שמהם נקראות רק כותרות</h3><p>את הכתבות של ${LINK_ONLY.map(s => esc(s.name)).join(', ')} ואת הכתבות הפוליטיות של N12 אי אפשר לקרוא באופן אוטומטי. הן מופיעות ברשימת הכתבות, והסיכומים וההשוואה יכולים להשתמש רק בכותרות שלהן.</p></li></ul></section>

<section><h2>איך שומרים על איזון</h2>
<ul class="tiles"><li><h3>מקום שווה</h3><p>לכל קבוצה אותו מקום בעמוד. סיכום קצר יותר אומר שנמצא אצלה פחות מידע.</p></li>
<li><h3>פתיחה במרכז</h3><p>כל אירוע נפתח בסיכום של המרכז. כשאין שם סיכום נפתחת קבוצה אחרת, שמתחלפת מאירוע לאירוע.</p></li>
<li><h3>כתבה מכל קבוצה בתורה</h3><p>ברשימה של כל הכתבות מופיעה כתבה אחת מכל קבוצה בכל פעם, כדי שאף צד לא ימלא את ראש הרשימה.</p></li>
<li><h3>צבעים</h3><p>הצבעים נועדו רק להבדיל בין הקבוצות, ואינם מייצגים מפלגות.</p></li>
<li><h3>אחוזים</h3><p>האחוזים משווים בין הצדדים לפי החלק מהאתרים של כל צד שסיקר את האירוע. לכל צד יש משקל קבוע: הערבי 20%, החרדי 15%, ו-65% מחולקים שווה בשווה בין הימין, המרכז והשמאל. צד שיש לו יותר אתרים לא מקבל יותר. כל אתר נספר פעם אחת, גם אם פרסם כמה כתבות. האחוזים שמוצגים מחושבים מתוך הצדדים שסיקרו, ולכן הסכום שלהם הוא 100, עד כדי עיגול. מסיבה זו צד יכול לקבל יותר מהמשקל הקבוע שלו כשצדדים אחרים סיקרו פחות.</p></li>
<li><h3>אתרים שלא נכללים באחוזים</h3><p>${uncounted('focus')} לא נכללים כי הם מתמקדים בתחקירים, בפרשנות, בביקורת תקשורת או בעיתונות מפלגתית, ולא בדיווח שוטף. ${uncounted('economy')} לא נכללים כי הם מתמקדים בכלכלה. הכתבות של כולם מופיעות באתר, אבל לא משפיעות על האחוזים.</p></li>
<li><h3>כפתור אפור</h3><p>כשקבוצה לא סיקרה אירוע, הכפתור שלה אפור. הכוונה היא רק לאתרים שברשימה הזאת.</p></li></ul></section></main>`;
}

export function missingPage(href: Href): string {
  return `<main class="wrap page"><h1>העמוד לא נמצא</h1>
<p>ייתכן שהקישור שגוי, או שהאירוע ישן וכבר הוסר. עמודי האירועים נשמרים כחודש.</p>
<p><a href="${href('home')}">לאירועים של היום</a></p></main>`;
}

function codeForm(label: string, before = ''): string {
  return `<form method="post" data-login>${before}
<label for="code">${label}</label><input id="code" name="code" autocomplete="off" autocapitalize="off" required>
<p class="wrong" role="alert" hidden>הקוד לא נכון. כדאי לבדוק אותו ולנסות שוב.</p>
<button type="submit">כניסה</button></form>`;
}

/**
 * The Worker shows this page at every address until the code is entered, and shows the error after a wrong one.
 * Everyone can see it, so it explains the site without showing an event.
 */
export function loginPage(href: Href): string {
  return `<main class="login welcome"><div><h1 class="logo">${MARK}<span>תמונה מלאה<small>${SLOGAN}</small></span></h1>
<p>אתר חדשות שמראה זה לצד זה איך כל חלקי התקשורת בישראל מסקרים את אירועי היום.</p>
<div class="bar">${ORDER.map(g => `<span class="c-${g}">${GROUP_NAMES[g]}</span>`).join('')}</div>
<ul><li>כתבות מ-${SOURCES.length + LINK_ONLY.length} אתרי חדשות, במקום אחד</li>
<li>סיכום קצר של כל צד, והשוואה ביניהם</li>
<li>קישור לכל כתבה באתר המקורי</li></ul></div>
${codeForm('קוד הכניסה שקיבלת', '<p>האתר פתוח כרגע למוזמנים בלבד.</p>')}
<p class="meta"><a href="${href('copyright')}">דיווח על הפרת זכויות יוצרים</a></p></main>`;
}

export function statsLoginPage(): string {
  return `<main class="login">${codeForm('קוד הנתונים', `${MARK}
<h1>תמונה מלאה</h1><p class="slogan">${SLOGAN}</p>
<p>העמוד הזה מציג את נתוני השימוש באתר, ופתוח רק לעורך.</p>`)}</main>`;
}

/** The Worker adds the counts. */
export function statsPage(): string {
  return `<main class="wrap page stats"><h1>נתוני שימוש</h1>
<!--stats-->
<h2>איך סופרים</h2>
<ul><li>קורא הוא דפדפן אחד. מי שנכנס גם מהטלפון וגם מהמחשב נספר פעמיים.</li>
<li>פתיחה היא כל טעינה של עמוד אירוע, גם אם אותו קורא פתח אותו קודם.</li>
<li>כניסה לכתבה היא לחיצה על קישור לכתבה בעמוד אירוע. פתיחה מתוך תפריט של לחיצה ארוכה או של הכפתור הימני לא נספרת.</li>
<li>טאבלט נספר בדרך כלל כטלפון. יש טאבלטים שמזדהים כמחשב.</li>
<li>כניסות מדפדפן שהוקלד בו קוד הנתונים ובדיקות של האתר לא נספרות.</li></ul></main>`;
}
