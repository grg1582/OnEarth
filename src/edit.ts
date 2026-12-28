import { articleId, type Article } from './article.ts';
import type { Event } from './cluster.ts';
import type { Card, EventView, Picture, Side } from './site/model.ts';
import { LINK_HOSTS, LINK_ONLY, SOURCES, type Group } from './sources.ts';
import { copiedWords, hasQuotation } from './summary-check.ts';

export const TOPICS = ['פוליטיקה', 'ביטחון', 'ביטחון וחוץ', 'חברה', 'כלכלה', 'משפט'];
export const MAX_POINTS = 5;

export interface Point {
  text: string;
  /** Ids of the articles that report this. They must belong to the same side. */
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
  links?: { sourceId: string; url: string; title: string }[];
  points: Partial<Record<Group, Point[]>>;
}

/** The editor's file. An event is skipped only when its subject is not one of the site's. */
export interface Edits {
  events: Edit[];
  skipped: { read: string[]; why: string }[];
}

export interface Problem {
  /** Without a group, the problem is in the whole event. */
  group?: Group;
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

/** Finds what was written about this event in an earlier run: the entry that shares the most articles with it. */
export function findFor<T extends { read: string[] }>(event: Event, written: T[]): T | undefined {
  const ids = new Set(event.articles.map(a => articleId(a.url)));
  let best: T | undefined;
  let most = 0;
  for (const w of written) {
    const shared = w.read.filter(id => ids.has(id)).length;
    if (shared > most) [best, most] = [w, shared];
  }
  return best;
}

/** The event's articles, without those that the editor dropped. */
export function kept(event: Event, edit: Edit): Article[] {
  const dropped = new Set(edit.dropped);
  return event.articles.filter(a => !dropped.has(articleId(a.url)));
}

/** Compares what the editor wrote with the articles. A side with a problem is shown without a summary. */
export function problems(event: Event, edit: Edit): Problem[] {
  const found: Problem[] = [];
  const articles = kept(event, edit);
  const byId = new Map(articles.map(a => [articleId(a.url), a]));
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
    const add = (text: string) => found.push({ group, text });
    if (points.length > MAX_POINTS) add(`${points.length} points`);
    for (const { text, from } of points) {
      const sources = from.map(id => byId.get(id));
      if (!text.trim() || !from.length || sources.some(a => a?.group !== group)) {
        add(`not from this side's articles: ${text}`);
        continue;
      }
      const reported = new Set(sources.flatMap(a => numbers(textOf(a!))));
      const unknown = numbers(text).filter(n => !reported.has(n));
      if (unknown.length) add(`${unknown.join(', ')} not in its articles: ${text}`);
      if (hasQuotation(text)) add(`quotation: ${text}`);
      const copied = copiedWords(text, texts);
      if (copied) add(`copied "${copied}": ${text}`);
      const outlet = namedOutlet(text);
      if (outlet) add(`names ${outlet}: ${text}`);
    }
  }
  return found;
}

/** Arabic articles that have no Hebrew headline yet. They are not shown. */
export function untranslated(event: Event, edit: Edit): Article[] {
  return kept(event, edit).filter(a => a.lang === 'ar' && !/[א-ת]/.test(edit.hebrew?.[articleId(a.url)] ?? ''));
}

export function toView(event: Event, edit: Edit): EventView {
  const failed = new Set(problems(event, edit).map(p => p.group));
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
    if (!known.has(url)) add(OUTLETS.get(sourceId)!.group, { sourceId, url, title, translated: false });
  }
  for (const [group, points] of Object.entries(edit.points)) {
    const side = sides[group as Group];
    if (side && !failed.has(group as Group)) side.points = points.map(p => p.text);
  }
  return {
    slug: edit.slug, title: edit.title, topic: edit.topic, sides,
    updatedAt: kept(event, edit).at(-1)?.publishedAt ?? event.articles.at(-1)!.publishedAt,
    ...(edit.picture && { picture: edit.picture }),
  };
}
