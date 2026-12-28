import { fetchText } from './fetch-source.ts';
import { isInScope } from './topic.ts';

/** How high the popular outlets put each story. The order of the events comes from it. */

interface FrontPage {
  sourceId: string;
  url: string;
  /** The address of a news story of this outlet, without "https://www.". */
  story: RegExp;
  /** A strip of the newest reports, which is ordered by time and not by importance. */
  strip?: RegExp;
  /** The page's code does not put a story's picture inside its link. */
  noPictures?: boolean;
}

/**
 * The most popular outlets of each side, by BY_POPULARITY, whose home page can be read and is ordered by importance. Their
 * sites refuse it in Channel 14, Kan, Israel Hayom, Channel 13, Channel 7, Davar and Zman Israel. JDN and A-Shams order
 * their stories by time, HaMechadesh puts its magazine first, and the financial papers put the stock market first.
 */
export const FRONT_PAGES: FrontPage[] = [
  { sourceId: 'ynet', url: 'https://www.ynet.co.il/', story: /^ynet\.co\.il\/(news|economy|environment-science)\/article\// },
  { sourceId: 'walla', url: 'https://www.walla.co.il/', story: /^walla\.co\.il\/(news|finance)\/(?!breaking-news)[^/]+\/\d/ },
  { sourceId: 'maariv', url: 'https://www.maariv.co.il/', story: /^maariv\.co\.il\/(news|economy|business)\/.*article-\d/ },
  { sourceId: 'n12', url: 'https://www.n12.co.il/', story: /^mako\.co\.il\/news-(?!entertainment|tip12|channel|special)[^?]*\/Article-/ },
  { sourceId: 'haaretz', url: 'https://www.haaretz.co.il/', story: /^haaretz\.co\.il\/.*\/ty-article/ },
  {
    sourceId: 'kikar', url: 'https://www.kikar.co.il/', story: /^kikar\.co\.il\/(?!vod|tags?|author)[a-z-]+\/[a-z0-9]+-[a-z0-9-]+$/,
    strip: /<astro-island[^>]*component-export="ScoopNews"[\s\S]*?<\/astro-island>/g, noPictures: true,
  },
  { sourceId: 'srugim', url: 'https://www.srugim.co.il/', story: /^srugim\.co\.il\/\d{6}/ },
  { sourceId: 'kore', url: 'https://www.kore.co.il/', story: /^kore\.co\.il\/viewArticle\/\d+$/ },
  { sourceId: 'panet', url: 'https://panet.com/', story: /^panet\.com\/story\/\d+$/ },
  { sourceId: 'kularab', url: 'https://kul-alarab.com/', story: /^kul-alarab\.com\/اخبار\// },
  // Not the opinions, films, podcasts, sports and culture.
  { sourceId: 'arab48', url: 'https://www.arab48.com/', story: /^arab48\.com\/(محليات|إسرائيليات|فلسطينيات|أخبار-عربية-ودولية)\/.*\/\d{4}\/\d\d\/\d\d\// },
];
/** Lower places are hardly seen when the page opens. */
export const PLACES = 10;

export interface FrontStory {
  sourceId: string;
  /** 1 is the main story. */
  place: number;
  url: string;
  title: string;
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const decode = (s: string) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) => {
  if (name) return ENTITIES[name.toLowerCase()] ?? all;
  const code = hex ? parseInt(hex, 16) : Number(dec);
  return code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

/** An address without the parts that differ between a feed and a home page. */
export function storyKey(address: string): string {
  const { hostname, pathname } = new URL(address);
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch { /* It stays as it is. */ }
  return hostname.replace(/^www\./, '') + path.replace(/\/$/, '');
}

/**
 * The first stories of a home page, in the order of the page. Only a link with a picture counts, because the
 * strip of the newest reports has none. A story's title is the heading in its link, or else the longest text.
 */
export function parseFrontPage(html: string, page: FrontPage): FrontStory[] {
  const body = html.replace(page.strip ?? /$^/, '').replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, '');
  const titles = new Map<string, string>();
  const headings = new Set<string>();
  const order = new Map<string, string>();
  for (const [, attributes, inner] of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = /\bhref=(?:"([^"]*)"|'([^']*)')/i.exec(attributes!);
    const address = URL.parse(decode(href?.[1] ?? href?.[2] ?? ''), page.url)?.href;
    if (!address?.startsWith('http')) continue;
    const key = storyKey(address);
    if (!page.story.test(key) || !isInScope({ url: address, categories: [] })) continue;
    const heading = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/i.exec(inner!)?.[2];
    const text = decode((heading ?? inner!).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (!headings.has(key) && (heading || text.length > (titles.get(key)?.length ?? 0))) titles.set(key, text);
    if (heading) headings.add(key);
    if (page.noPictures ? text : /<img|<picture|background-image/i.test(inner!)) order.set(key, order.get(key) ?? address);
  }
  return [...order].filter(([key]) => titles.has(key)).slice(0, PLACES)
    .map(([key, url], i) => ({ sourceId: page.sourceId, place: i + 1, url, title: titles.get(key)!.slice(0, 200) }));
}

const OPENING_LENGTH = 700;

/** What an article's page says at its start: the description that it gives for links to it, and its first lines. */
export function parseOpening(html: string): string {
  const tag = html.match(/<meta\b[^>]*>/gi)?.find((t) => /\b(?:name|property)=["']?(?:og:)?description\b/i.test(t)) ?? '';
  const content = /\bcontent=(?:"([^"]*)"|'([^']*)')/i.exec(tag);
  let lines = '';
  const body = /"articleBody"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(html)?.[1];
  try {
    lines = JSON.parse(body ?? '""') as string;
  } catch { /* The description is enough. */ }
  return decode(`${content?.[1] ?? content?.[2] ?? ''} ${lines.replace(/<[^>]+>/g, ' ')}`).replace(/\s+/g, ' ').trim().slice(0, OPENING_LENGTH);
}

/** Reads the start of each story's article, so that the editor can see which event it is about. Empty when it cannot be read. */
export async function readOpenings(stories: FrontStory[]): Promise<string[]> {
  return Promise.all(stories.map((s) => fetchText(s.url).then(parseOpening, () => '')));
}

/** Reads the home pages. One that fails is reported and left out. */
export async function readFrontPages(): Promise<{ stories: FrontStory[]; errors: string[] }> {
  const errors: string[] = [];
  const stories = await Promise.all(FRONT_PAGES.map(async (page) => {
    try {
      const found = parseFrontPage(await fetchText(page.url), page);
      if (found.length < 3) throw new Error(`only ${found.length} stories found`);
      return found;
    } catch (e) {
      errors.push(`Home page of ${page.sourceId}: ${e instanceof Error ? e.message : String(e)}`);
      return [];
    }
  }));
  return { stories: stories.flat(), errors };
}
