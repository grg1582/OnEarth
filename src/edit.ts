import { articleId, type Article } from './article.ts';
import { closeness, level, MAX_TAKEN, taken } from './closeness.ts';
import type { Event } from './cluster.ts';
import { APPROVED, ownSummary } from './excerpt.ts';
import type { Card, Comparison, EventView, Picture, Side } from './site/model.ts';
import { LINK_HOSTS, LINK_ONLY, SOURCES, type Group } from './sources.ts';
import { copiedWords, hasQuotation } from './summary-check.ts';

export const TOPICS = ['פוליטיקה', 'ביטחון', 'ביטחון וחוץ', 'חברה', 'כלכלה', 'משפט'];
export const MAX_POINTS = 5;
export const MAX_DIFFERENCES = 3;
/** A comparison is read at a glance, beside the full summaries. */
const MAX_VIEW_LENGTH = 130;
const MAX_OVERVIEW_LENGTH = 220;

export interface Point {
  text: string;
  /** Ids of the articles that report this. They must belong to the same side. For those in `links`, only the headline counts. */
  from: string[];
}

/** What the editor writes about one event. Articles are named by `articleId`. */
export interface Edit {
  /** ASCII, used in the page address. It stays the same when the event is updated. */
  slug: string;
  /** Neutral and factual. */
  title: string;
  topic: string;
  picture?: Picture;
  /** Every article that the editor has seen. */
  read: string[];
  /** Articles that the grouping put here by mistake. */
  dropped?: string[];
  /** The headline of each Arabic article, in Hebrew. */
  hebrew?: Record<string, string>;
  /** Articles that a search found, from the outlets in LINK_HOSTS. */
  links?: { sourceId: string; url: string; title: string; /** Set by save-edits: the event's last report when the link was found. */ at?: string }[];
  /**
   * The slug of a later event that made this one out of date, such as an attack after the reports that one may come. It
   * leaves the home page for the archive, and the two pages lead to each other.
   */
  overtakenBy?: string;
  /** The texts that were proofread, by `textId`. Set by `proofread`. */
  proofread?: string[];
  points: Partial<Record<Group, Point[]>>;
  /**
   * Needed when two sides or more have a summary. It is written again whenever a summary changes. The points of its
   * overview may name articles of any side.
   */
  comparison?: Omit<Comparison, 'overview'> & { overview: Point[] };
}

/** The editor's file. An event is skipped only when its subject is not one of the site's. */
export interface Edits {
  events: Edit[];
  skipped: { read: string[]; why: string }[];
  /** An article (its id) of the event that a home page story is about, by the id of the story's address. Its headline did not show it. */
  stories?: Record<string, string>;
}

export interface Problem {
  /** The side or the part with the problem, which is not shown. Without it, the problem is in the whole event. */
  part?: Group | 'comparison';
  text: string;
}

const OUTLETS = new Map([...SOURCES, ...LINK_ONLY].map(s => [s.id, s]));
/** These names are also ordinary words, so they cannot be looked for. */
const WORD_NAMES = new Set(['haaretz', 'davar', 'kore']);
const NAMES = [...OUTLETS.values()].filter(s => !WORD_NAMES.has(s.id)).map(s => s.name);

const numbers = (text: string): string[] => text.match(/\d+(?:[.,:]\d+)*/g) ?? [];
const textOf = (a: Article): string => `${a.title} ${a.excerpt}`;

function namedOutlet(text: string): string | undefined {
  return NAMES.find(n => new RegExp(`(^|[^\\p{L}])[בלמהוש]?${n}([^\\p{L}]|$)`, 'u').test(text));
}

/** Finds what was written about this event in an earlier run: the entry that shares the most articles with it. Those that the editor dropped are about something else. */
export function findFor<T extends { read: string[]; dropped?: string[] }>(event: Event, written: T[]): T | undefined {
  const ids = new Set(event.articles.map(a => articleId(a.url)));
  let best: T | undefined;
  let most = 0;
  for (const w of written) {
    const shared = w.read.filter(id => ids.has(id) && !w.dropped?.includes(id)).length;
    if (shared > most) [best, most] = [w, shared];
  }
  return best;
}

/** The first event of the home page needs articles from each of these sides. */
const LEAD_SIDES: Group[] = ['right', 'center', 'left'];

/** Puts first the highest event that the right, the center and the left all have articles on. The rest keep their order. */
export function withLead(views: EventView[]): EventView[] {
  const lead = views.find(v => LEAD_SIDES.every(g => v.sides[g]?.cards.length));
  return lead ? [lead, ...views.filter(v => v !== lead)] : views;
}

/** The event that overtook this one and was not overtaken itself. Undefined when there is none, or when the names lead in a circle. */
export function laterOf<T extends Pick<Edit, 'slug' | 'overtakenBy'>>(edit: T, written: T[]): T | undefined {
  const passed = new Set([edit]);
  let last = edit;
  while (last.overtakenBy) {
    const next = written.find(w => w.slug === last.overtakenBy);
    if (!next) break;
    if (passed.has(next)) return undefined;
    passed.add(last = next);
  }
  return last === edit ? undefined : last;
}

/** The event's articles, without those that the editor dropped. */
export function kept(event: Event, edit: Edit): Article[] {
  const dropped = new Set(edit.dropped);
  return event.articles.filter(a => !dropped.has(articleId(a.url)));
}

/** What a point can rest on. */
interface Source {
  group: Group;
  text: string;
}

function sourcesOf(event: Event, edit: Edit): Map<string, Source> {
  return new Map([
    ...(edit.links ?? []).map((l): [string, Source] => [articleId(l.url), { group: OUTLETS.get(l.sourceId)!.group, text: l.title }]),
    ...kept(event, edit).map((a): [string, Source] => [articleId(a.url), { group: a.group, text: textOf(a) }]),
  ]);
}

/**
 * Checks a comparison. In the overview, each number must be in the articles that the point names. In the views, it must
 * be in the summary of every side it is given to.
 */
function comparisonProblems(edit: Edit, summaries: Map<Group, string>, known: Map<string, Source>, sources: string[]): string[] {
  const { comparison } = edit;
  if (!comparison) return summaries.size > 1 ? ['missing'] : [];
  const found: string[] = [];
  const { overview = [], shared, differences } = comparison;
  if (overview.length < 2 || overview.length > MAX_POINTS) found.push(`${overview.length} points in the overview`);
  const seen = new Set<Group>();
  for (const { text, from } of overview) {
    const named = from.flatMap(id => known.get(id) ?? []);
    if (!text.trim() || !named.length || named.length < from.length) found.push(`not from this event's articles: ${text}`);
    if (text.length > MAX_OVERVIEW_LENGTH) found.push(`${text.length} characters: ${text}`);
    const reported = new Set(named.flatMap(a => numbers(a.text)));
    const unknown = numbers(text).filter(n => !reported.has(n));
    if (unknown.length) found.push(`${unknown.join(', ')} not in its articles: ${text}`);
    for (const a of named) seen.add(a.group);
  }
  for (const side of summaries.keys()) if (overview.length && !seen.has(side)) found.push(`${side} is left out of the overview`);
  if (!differences.length || differences.length > MAX_DIFFERENCES) found.push(`${differences.length} differences`);
  if (shared && shared.sides.length < 2) found.push('one side cannot share something');
  for (const { subject, views } of differences) {
    if (!subject.trim() || views.length < 2) found.push(`fewer than two views: ${subject}`);
    const sides = views.flatMap(v => v.sides);
    if (new Set(sides).size !== sides.length) found.push(`a side appears twice: ${subject}`);
  }
  const all = [...shared ? [shared] : [], ...differences.flatMap(d => d.views)];
  for (const { sides, text } of all) {
    if (!text.trim() || !sides.length) found.push(`empty: ${text}`);
    if (text.length > MAX_VIEW_LENGTH) found.push(`${text.length} characters: ${text}`);
    for (const side of sides) {
      const summary = summaries.get(side);
      if (!summary) found.push(`${side} has no summary: ${text}`);
      const unknown = numbers(text).filter(n => !numbers(summary ?? '').includes(n));
      if (summary && unknown.length) found.push(`${unknown.join(', ')} not in the summary of ${side}: ${text}`);
    }
  }
  for (const text of [...overview.map(p => p.text), ...all.map(v => v.text), ...differences.map(d => d.subject)]) {
    if (hasQuotation(text)) found.push(`quotation: ${text}`);
    const copied = copiedWords(text, sources);
    if (copied) found.push(`copied "${copied}": ${text}`);
    const outlet = namedOutlet(text);
    if (outlet) found.push(`names ${outlet}: ${text}`);
  }
  const compared = new Set(all.flatMap(v => v.sides));
  for (const side of summaries.keys()) if (!compared.has(side)) found.push(`${side} is left out`);
  return found;
}

/** Compares what the editor wrote with the articles. A side with a problem is shown without a summary. */
export function problems(event: Event, edit: Edit): Problem[] {
  const found: Problem[] = [];
  const articles = kept(event, edit);
  const byId = sourcesOf(event, edit);
  const texts = [...articles.map(textOf), ...Object.values(edit.hebrew ?? {}), ...(edit.links ?? []).map(l => l.title)];

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(edit.slug)) found.push({ text: `slug: ${edit.slug}` });
  if (!edit.title.trim()) found.push({ text: 'no title' });
  if (hasQuotation(edit.title)) found.push({ text: `the title has a quotation: ${edit.title}` });
  const taken = copiedWords(edit.title, articles.map(a => a.title));
  if (taken) found.push({ text: `the title copies "${taken}": ${edit.title}` });
  if (!TOPICS.includes(edit.topic)) found.push({ text: `topic: ${edit.topic}` });
  for (const l of edit.links ?? []) {
    const host = URL.canParse(l.url) ? new URL(l.url).hostname : '';
    if (!LINK_HOSTS[l.sourceId]?.some(h => host === h || host.endsWith(`.${h}`))) found.push({ text: `link: ${l.sourceId} ${l.url}` });
  }

  for (const [key, points] of Object.entries(edit.points)) {
    const group = key as Group;
    const add = (text: string) => found.push({ part: group, text });
    if (points.length > MAX_POINTS) add(`${points.length} points`);
    for (const { text, from } of points) {
      const sources = from.map(id => byId.get(id));
      if (!text.trim() || !from.length || sources.some(a => a?.group !== group)) {
        add(`not from this side's articles: ${text}`);
        continue;
      }
      const reported = new Set(sources.flatMap(a => numbers(a!.text)));
      const unknown = numbers(text).filter(n => !reported.has(n));
      if (unknown.length) add(`${unknown.join(', ')} not in its articles: ${text}`);
      if (hasQuotation(text)) add(`quotation: ${text}`);
      const copied = copiedWords(text, texts);
      if (copied) add(`copied "${copied}": ${text}`);
      const outlet = namedOutlet(text);
      if (outlet) add(`names ${outlet}: ${text}`);
    }
  }

  const failed = new Set(found.map(p => p.part));
  const summaries = new Map((Object.entries(edit.points) as [Group, Point[]][])
    .filter(([group, points]) => points.length && !failed.has(group))
    .map(([group, points]) => [group, points.map(p => p.text).join(' ')]));
  for (const text of comparisonProblems(edit, summaries, byId, texts)) found.push({ part: 'comparison', text });
  return found;
}

/** Arabic articles that have no Hebrew headline yet. They are not shown. */
export function untranslated(event: Event, edit: Edit): Article[] {
  return kept(event, edit).filter(a => a.lang === 'ar' && !/[א-ת]/.test(edit.hebrew?.[articleId(a.url)] ?? ''));
}

/** The sides that have articles and no summary. A side with only a headline gets a summary of one point from it. */
export function unsummarised(event: Event, edit: Edit): Group[] {
  return [...new Set([...sourcesOf(event, edit).values()].map(s => s.group))].filter(g => !edit.points[g]?.length);
}

/**
 * Sentences that follow an outlet's wording with small changes, and summaries that have much of one text. Only
 * `save-edits` asks for it, so that a page that is already on the site does not lose a summary because of it.
 */
export function tooClose(event: Event, edit: Edit): string[] {
  const texts = [
    ...kept(event, edit).flatMap(a => [a.title, a.excerpt]), ...Object.values(edit.hebrew ?? {}), ...(edit.links ?? []).map(l => l.title),
  ];
  const { overview = [], shared, differences = [] } = edit.comparison ?? {};
  const parts: [string, string[]][] = [
    ['title', [edit.title]],
    ...Object.entries(edit.points).map(([group, points]): [string, string[]] => [group, points.map(p => p.text)]),
    ['comparison', [...overview, ...shared ? [shared] : [], ...differences.flatMap(d => d.views)].map(v => v.text)],
  ];
  return parts.flatMap(([part, own]) => [
    ...own.flatMap(text => {
      const source = texts.find(t => level(closeness(text, t)) === 'high');
      return source ? [`${part}: too close to an article, write it in another way: ${text}\n    the article: ${source}`] : [];
    }),
    ...texts.filter(t => taken(own, t) >= MAX_TAKEN).map(t => `${part}: together these have too much of one article: ${t}`),
  ]);
}

/** The one article that a side's whole summary rests on, by its id. */
function onlySource(points: Point[]): string | undefined {
  const from = new Set(points.flatMap(p => p.from));
  return from.size === 1 ? [...from][0] : undefined;
}

/**
 * The sides whose summary rests on one article and is longer than one sentence. Such a summary could take the place of
 * the article. Only `save-edits` and `brief` ask for it, so a page that is already on the site keeps its summary.
 */
export function tooLong(edit: Edit): Group[] {
  return (Object.entries(edit.points) as [Group, Point[]][])
    .filter(([, points]) => onlySource(points) && (points.length > 1 || /[.!?]\s+\S/.test(points[0]!.text)))
    .map(([group]) => group);
}

export function toView(event: Event, edit: Edit, approved = APPROVED): EventView {
  const failed = new Set(problems(event, edit).map(p => p.part));
  const missing = new Set(untranslated(event, edit));
  const sides: Partial<Record<Group, Side>> = {};
  const add = (group: Group, card: Card) => (sides[group] ??= { points: [], cards: [] }).cards.push(card);
  for (const a of kept(event, edit)) {
    if (missing.has(a)) continue;
    const translated = a.lang === 'ar';
    add(a.group, {
      sourceId: a.sourceId, url: a.url, title: translated ? edit.hebrew![articleId(a.url)]! : a.title, translated, publishedAt: a.publishedAt,
    });
  }
  const known = new Set(event.articles.map(a => a.url));
  for (const { sourceId, url, title } of edit.links ?? []) {
    if (known.has(url)) continue;
    const used = Object.values(edit.points).some(points => points.some(p => p.from.includes(articleId(url))));
    add(OUTLETS.get(sourceId)!.group, { sourceId, url, title, translated: false, ...(used && { headlineUsed: true }) });
  }
  for (const [group, points] of Object.entries(edit.points)) {
    const side = sides[group as Group];
    if (side && !failed.has(group as Group)) side.points = points.map(p => p.text);
  }
  const articles = new Map(kept(event, edit).map(a => [articleId(a.url), a]));
  for (const side of Object.values(sides)) {
    // The outlets are asked for this only where theirs is the one article of its side.
    const only = side.cards.length === 1 ? articles.get(articleId(side.cards[0]!.url)) : undefined;
    const text = only && ownSummary(only, approved);
    if (text) side.own = { sourceId: only.sourceId, url: only.url, text };
  }
  return {
    slug: edit.slug, title: edit.title, topic: edit.topic, sides,
    updatedAt: kept(event, edit).at(-1)?.publishedAt ?? event.articles.at(-1)!.publishedAt,
    ...(edit.picture && { picture: edit.picture }),
    ...(edit.comparison && !failed.has('comparison') && { comparison: { ...edit.comparison, overview: edit.comparison.overview.map(p => p.text) } }),
  };
}
