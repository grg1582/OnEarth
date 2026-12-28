import { XMLParser } from 'fast-xml-parser';
import type { Article } from './article.ts';
import { parseDate } from './dates.ts';
import type { Source } from './sources.ts';
import { clip, plainText } from './text.ts';

const EXCERPT_MAX = 400;

const xml = new XMLParser({
  ignoreAttributes: true,
  parseTagValue: false,
  // Entities are decoded in plainText, which also handles HTML inside the text.
  processEntities: false,
  isArray: (name) => ['item', 'url', 'category'].includes(name),
});

interface Raw {
  title: unknown;
  link: unknown;
  excerpt?: unknown;
  date: unknown;
  categories?: unknown[];
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function absoluteUrl(raw: string, source: Source): string | null {
  let link = plainText(raw);
  // Arab48 leaves out the slash between the host and the path.
  if (source.baseUrl) {
    const host = new URL(source.baseUrl).host;
    const at = link.indexOf(host);
    if (at >= 0) link = '/' + link.slice(at + host.length).replace(/^\/+/, '');
  }
  try {
    const url = new URL(link, source.baseUrl ?? source.urls[0]);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid)/.test(key)) url.searchParams.delete(key);
    return url.href;
  } catch {
    return null;
  }
}

function toArticle(raw: Raw, source: Source, now: Date): Article | null {
  const title = plainText(str(raw.title));
  const url = str(raw.link) ? absoluteUrl(str(raw.link), source) : null;
  const date = parseDate(plainText(str(raw.date)));
  if (!title || !url || !date) return null;
  // A time in the future is a feed error. Allow for small clock differences.
  if (date.getTime() > now.getTime() + 15 * 60_000) return null;
  const excerpt = plainText(str(raw.excerpt)).replace(/\s*The post .* appeared first on .*$/, '');
  return {
    url, title, excerpt: clip(excerpt, EXCERPT_MAX),
    sourceId: source.id, group: source.group, lang: source.lang,
    categories: (raw.categories ?? []).map((c) => plainText(str(c))).filter(Boolean),
    publishedAt: date.toISOString(),
  };
}

function rawFromRss(body: string): Raw[] {
  const items: Record<string, unknown>[] = xml.parse(body)?.rss?.channel?.item ?? [];
  return items.map((i) => ({
    title: i.title, link: i.link, excerpt: i.description, date: i.pubDate, categories: i.category as unknown[] | undefined,
  }));
}

function rawFromNewsSitemap(body: string): Raw[] {
  const urls: Record<string, any>[] = xml.parse(body)?.urlset?.url ?? [];
  return urls.map((u) => ({
    title: u['news:news']?.['news:title'], link: u.loc, date: u['news:news']?.['news:publication_date'],
    // The site's sections are the first parts of the path.
    categories: sections(str(u.loc)),
  }));
}

function sections(loc: string): string[] {
  try {
    return new URL(loc).pathname.split('/').filter(Boolean).slice(0, -2).map(decodeURIComponent);
  } catch {
    return [];
  }
}

const AGO_UNITS: [RegExp, number][] = [
  [/دقيق|دقائق/, 60_000],
  [/ساع/, 3_600_000],
  [/يوم|أيام|ايام/, 86_400_000],
];

/** Reads times such as "منذ 41 دقيقة". */
export function parseArabicAgo(text: string, now: Date): Date | null {
  const unit = AGO_UNITS.find(([re]) => re.test(text));
  if (!unit) return null;
  const dual = /دقيقتين|ساعتين|يومين/.test(text);
  const n = dual ? 2 : Number(/\d+/.exec(text)?.[0] ?? 1);
  return new Date(now.getTime() - n * unit[1]);
}

/**
 * Panet has no feed, so this reads the story blocks on its home page. Each block starts with
 * a share link that holds the headline and the story number, and then gives the age.
 */
function rawFromPanetHome(body: string, now: Date): Raw[] {
  const share = /whatsapp:\/\/send\?text=([^"]*?)\+\s*https?:\/\/[^"/]*\/story\/(\d+)"/g;
  const starts = [...body.matchAll(share)];
  return starts.map((m, i) => {
    const block = body.slice(m.index, starts[i + 1]?.index ?? body.length);
    // A block can also hold the intro of another story, so match the intro by its story number.
    const excerpt = [...body.matchAll(/<a\s([^>]*story-intro[^>]*)>([\s\S]*?)<\/a>/g)]
      .find((a) => a[1]!.includes(`/story/${m[2]}"`))?.[2];
    const ago = /class="[^"]*time-ago[^>]*>([\s\S]*?)<\/div>/.exec(block)?.[1];
    return {
      title: m[1], link: `https://panet.com/story/${m[2]}`, excerpt,
      date: (ago && parseArabicAgo(plainText(ago), now)?.toISOString()) || '',
    };
  });
}

export function parseFeed(body: string, source: Source, now = new Date()): Article[] {
  const raw =
    source.kind === 'rss' ? rawFromRss(body)
    : source.kind === 'news-sitemap' ? rawFromNewsSitemap(body)
    : rawFromPanetHome(body, now);
  const byUrl = new Map<string, Article>();
  for (const r of raw) {
    const a = toArticle(r, source, now);
    if (a && !byUrl.has(a.url)) byUrl.set(a.url, a);
  }
  return [...byUrl.values()];
}
