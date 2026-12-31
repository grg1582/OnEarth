import { articleId, type Article } from './article.ts';
import { FRONT_PAGES, storyKey, type FrontStory } from './front-pages.ts';
import { BY_POPULARITY, LINK_ONLY, SOURCES, type Group, type Source } from './sources.ts';

/** Two groups of articles join when their average similarity is at least this. */
export const THRESHOLD = 0.5;
/** A home page story belongs to an event when its similarity to the event's three closest articles is at least this. */
const STORY_THRESHOLD = 0.55;

export interface Event {
  /** The address of the event's first article, so that the key stays the same as reports are added. */
  id: string;
  articles: Article[];
  sourceIds: string[];
  groups: Group[];
  /** Its highest place on the home page of each popular outlet that shows it. 1 is the main story. */
  front: Record<string, number>;
}

/** Removes what all the vectors share, which makes unrelated news less similar. */
export function center(vectors: Float32Array[]): Float32Array[] {
  const width = vectors[0]?.length ?? 0;
  const mean = new Float64Array(width);
  for (const v of vectors) for (let k = 0; k < width; k++) mean[k]! += v[k]! / vectors.length;
  return vectors.map((v) => {
    const c = v.map((x, k) => x - mean[k]!);
    const norm = Math.hypot(...c) || 1;
    return c.map((x) => x / norm);
  });
}

/** Average-linkage clustering. Returns groups of indexes into `vectors`. */
export function cluster(vectors: Float32Array[], threshold = THRESHOLD): number[][] {
  const n = vectors.length;
  const members: (number[] | null)[] = vectors.map((_, i) => [i]);
  const sim = vectors.map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let dot = 0;
      const a = vectors[i]!, b = vectors[j]!;
      for (let k = 0; k < a.length; k++) dot += a[k]! * b[k]!;
      sim[i]![j] = sim[j]![i] = dot;
    }
  }
  const nearest = (i: number): number => {
    let best = -1;
    for (let j = 0; j < n; j++) if (j !== i && members[j] && (best < 0 || sim[i]![j]! > sim[i]![best]!)) best = j;
    return best;
  };
  const near = members.map((_, i) => nearest(i));

  for (;;) {
    let a = -1;
    for (let i = 0; i < n; i++) {
      if (members[i] && near[i]! >= 0 && (a < 0 || sim[i]![near[i]!]! > sim[a]![near[a]!]!)) a = i;
    }
    if (a < 0 || sim[a]![near[a]!]! < threshold) break;
    const b = near[a]!;
    const sizeA = members[a]!.length, sizeB = members[b]!.length;
    for (let j = 0; j < n; j++) {
      if (j === a || j === b || !members[j]) continue;
      sim[a]![j] = sim[j]![a] = (sim[a]![j]! * sizeA + sim[b]![j]! * sizeB) / (sizeA + sizeB);
    }
    members[a]!.push(...members[b]!);
    members[b] = null;
    for (let i = 0; i < n; i++) if (members[i] && (i === a || near[i] === a || near[i] === b)) near[i] = nearest(i);
  }
  return members.filter((m) => m !== null);
}

/**
 * Keeps an event whole between updates. New articles can split it in two, and then a summary would lose articles
 * that it was written from. `written` holds the articles of each event that the editor wrote about. They all
 * move to the cluster that has the most of them.
 */
export function rejoin(clusters: number[][], written: number[][]): number[][] {
  let out = clusters;
  for (const event of written) {
    const own = new Set(event);
    const shared = (c: number[]) => c.filter((i) => own.has(i)).length;
    const home = out.reduce<number[]>((best, c) => (shared(c) > shared(best) ? c : best), []);
    if (!home.length) continue;
    out = out.map((c) => (c === home ? [...new Set([...home, ...event])] : c.filter((i) => !own.has(i)))).filter((c) => c.length);
  }
  return out;
}

/** Takes articles that the editor dropped from an event out of its cluster, each into one of its own. */
export function separate(clusters: number[][], written: { kept: number[]; dropped: number[] }[]): number[][] {
  return written.reduce((all, { kept, dropped }) => all.flatMap((c) => {
    if (!c.some((i) => kept.includes(i))) return [c];
    const out = c.filter((i) => dropped.includes(i));
    return out.length ? [c.filter((i) => !out.includes(i)), ...out.map((i) => [i])] : [c];
  }), clusters);
}

/** Moves an article into the cluster that `target` is in. */
export function join(clusters: number[][], article: number, target: number): number[][] {
  const home = clusters.find((c) => c.includes(target));
  if (!home || home.includes(article)) return clusters;
  return clusters.map((c) => (c === home ? [...c, article] : c.filter((i) => i !== article))).filter((c) => c.length);
}

/** An article that the editor found with a search and matched to the event by its headline. `at` is about when it was published. */
export interface Found {
  sourceId: string;
  at?: string;
}

/** An event is shown for its coverage in this time. */
const RANK_HOURS = 24;
/** After this time an outlet's report counts half as much, and after twice the time a quarter. */
const HALF_LIFE_HOURS = 4;
/** What an event gets from one side when it is the main story of all the home pages of that side. */
const FRONT_POINTS = 2;
/** The leading outlets of each side. The top of their home pages counts more. Channel 14 leads on the right, but it refuses to be read, so Walla stands in for it. */
export const LEADERS: Record<Group, string[]> = { right: ['walla'], center: ['ynet', 'n12'], left: ['haaretz'], haredi: ['kore'], arab: ['panet'] };
/** What an event gets on top of that from one side when it is the main story of the leading outlets of that side. This part does not fade, because what leads there now is the news of now. */
const LEADER_POINTS = 2;
/** What an event gets from one side when all the outlets of that side have a report from this minute. */
const COVERAGE_POINTS = 1;
/** The part of these points that each side gives. The Haredi side speaks to a smaller public. */
const SIDE_WEIGHT: Record<Group, number> = { right: 1, center: 1, left: 1, haredi: 0.5, arab: 1 };
/** In these sides an outlet counts more the more it is read. In the others all outlets count the same. */
const BY_READERS: Group[] = ['right'];
/** What each outlet counts within its side: of six by readers, the most read counts 6 and the least read 1. */
const OUTLET_WEIGHT = new Map((Object.keys(SIDE_WEIGHT) as Group[]).flatMap((group) => {
  const ids = [...SOURCES, ...LINK_ONLY].filter((s) => s.group === group).map((s) => s.id).sort((a, b) => BY_POPULARITY.indexOf(a) - BY_POPULARITY.indexOf(b));
  return ids.map((id, i) => [id, BY_READERS.includes(group) ? ids.length - i : 1] as const);
}));
const sides = (outlets: Source[]) => (Object.keys(SIDE_WEIGHT) as Group[]).map((group) => ({ group, weight: SIDE_WEIGHT[group], ids: outlets.filter((s) => s.group === group).map((s) => s.id) }));
/** The outlets of each side that can be read, those with the ones that only a search finds, and those whose home pages are read. */
const SIDES = sides(SOURCES);
const ALL_SIDES = sides([...SOURCES, ...LINK_ONLY]);
const FRONT_SIDES = SIDES.map(({ group, weight, ids }) => ({ group, weight, ids: ids.filter((id) => FRONT_PAGES.some((p) => p.sourceId === id)) })).filter((s) => s.ids.length);
const LEADER_SIDES = SIDES.map(({ group, weight }) => ({ group, weight, ids: LEADERS[group] }));
/** After this time an event stands half as high, however many reports still come in about it. */
const EVENT_HALF_LIFE_HOURS = 8;
/** An event is as old as the first report of this outlet, counted in the order in which they came. */
const OUTLETS_TO_START = 3;

/**
 * Finds the event of each home page story, as an index into `clusters`: by what the editor chose, by its address, or else
 * by the headlines that are closest to its own. `chosen` has the editor's choices, by the id of the story's address.
 */
export function findEvents(
  stories: FrontStory[], storyVectors: Float32Array[], articles: Article[], vectors: Float32Array[], clusters: number[][],
  chosen: Map<string, number> = new Map(),
): (number | undefined)[] {
  const at = new Map(clusters.flatMap((c, n) => c.map((i) => [storyKey(articles[i]!.url), n] as const)));
  const dot = (a: Float32Array, b: Float32Array) => a.reduce((sum, x, k) => sum + x * b[k]!, 0);
  return stories.map((story, s) => {
    const known = chosen.get(articleId(story.url)) ?? at.get(storyKey(story.url));
    if (known !== undefined) return known;
    const close = clusters.map((c) => {
      const nearest = c.map((i) => dot(storyVectors[s]!, vectors[i]!)).sort((a, b) => b - a).slice(0, 3);
      return nearest.reduce((sum, x) => sum + x, 0) / nearest.length;
    });
    const best = close.reduce((b, x, n) => (x > close[b]! ? n : b), 0);
    return (close[best] ?? 0) >= STORY_THRESHOLD ? best : undefined;
  });
}

/** The highest place of each event on each home page. `found` comes from findEvents. */
export function placeStories(stories: FrontStory[], found: (number | undefined)[], clusters: number[][]): Record<string, number>[] {
  const places: Record<string, number>[] = clusters.map(() => ({}));
  for (const [s, { sourceId, place }] of stories.entries()) {
    const event = places[found[s] ?? -1];
    if (event) event[sourceId] = Math.min(event[sourceId] ?? Infinity, place);
  }
  return places;
}

/**
 * How high an event stands on the site. The main story of a home page counts as 1, the second as 1/2, the third as 1/3, and
 * so on. The home pages of the LEADERS count once more by themselves, and that part does not fade. The part of a side's outlets that reported on the event gives a little more. All three are averages within a side, so
 * that a side does not weigh more because it has more outlets, and OUTLET_WEIGHT is the weight in the average. An outlet's part fades with the age of its last report, and
 * the whole with the age of the event, so that a story from the morning does not lead the site all day because of its
 * follow-ups. `linked` are the articles that a search found. Without it nobody has searched yet, and the outlets that only a
 * search finds are left out of the averages, so that a new event does not stand lower for it.
 */
export function score(event: Pick<Event, 'articles' | 'front'>, now: Date, linked?: Found[]): number {
  const first = new Map<string, number>();
  const latest = new Map<string, number>();
  for (const a of event.articles) {
    const at = Date.parse(a.publishedAt);
    first.set(a.sourceId, Math.min(first.get(a.sourceId) ?? Infinity, at));
    latest.set(a.sourceId, Math.max(latest.get(a.sourceId) ?? 0, at));
  }
  const newest = Math.max(...latest.values());
  for (const { sourceId, at } of linked ?? []) latest.set(sourceId, Math.max(latest.get(sourceId) ?? 0, at ? Date.parse(at) : newest));
  // An outlet can show a story at the top that its feed does not have. The event's last report then gives the time.
  const left = (since: number, halfLife: number) => 0.5 ** (Math.max(0, now.getTime() - since) / 3_600_000 / halfLife);
  const fresh = (sourceId: string) => left(latest.get(sourceId) ?? newest, HALF_LIFE_HOURS);
  const place = (sourceId: string) => (event.front[sourceId] ? fresh(sourceId) / event.front[sourceId] : 0);
  const reported = (sourceId: string) => (latest.has(sourceId) ? fresh(sourceId) : 0);
  const total = (ids: string[], value: (sourceId: string) => number) => ids.reduce((n, id) => n + OUTLET_WEIGHT.get(id)! * value(id), 0);
  const perSide = (sides: typeof SIDES, value: (sourceId: string) => number) =>
    sides.reduce((sum, { weight, ids }) => sum + (weight * total(ids, value)) / total(ids, () => 1), 0);
  const points = perSide(FRONT_SIDES, place) * FRONT_POINTS + perSide(linked ? ALL_SIDES : SIDES, reported) * COVERAGE_POINTS;
  const start = [...first.values()].sort((a, b) => a - b).slice(0, OUTLETS_TO_START).at(-1)!;
  const top = perSide(LEADER_SIDES, (sourceId) => (event.front[sourceId] ? 1 / event.front[sourceId] : 0)) * LEADER_POINTS;
  return points * left(start, EVENT_HALF_LIFE_HOURS) + top;
}

/** Some outlets publish one article at two addresses. */
function withoutRepeats(articles: Article[]): Article[] {
  const seen = new Set<string>();
  return articles.filter((a) => {
    const key = `${a.sourceId} ${a.title}`;
    return !seen.has(key) && seen.add(key);
  });
}

/**
 * Builds events, in the order of the site, which `score` gives. An event needs `minSources` outlets in the last day, or
 * on their home pages now, because with fewer there is little to compare. `places` comes from placeStories.
 */
export function toEvents(articles: Article[], clusters: number[][], now: Date, places: Record<string, number>[] = [], minSources = 4, linked: (Found[] | undefined)[] = []): Event[] {
  const recent = now.getTime() - RANK_HOURS * 3_600_000;
  return clusters
    .map((indexes, n) => {
      const list = withoutRepeats(indexes.map((i) => articles[i]!).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)));
      const event: Event = {
        id: list[0]!.url,
        articles: list,
        sourceIds: [...new Set(list.map((a) => a.sourceId))],
        groups: [...new Set(list.map((a) => a.group))],
        front: places[n] ?? {},
      };
      const outlets = new Set([...list.filter((a) => Date.parse(a.publishedAt) >= recent).map((a) => a.sourceId), ...Object.keys(event.front), ...(linked[n] ?? []).map((l) => l.sourceId)]);
      return { event, outlets: outlets.size, score: score(event, now, linked[n]) };
    })
    .filter(({ outlets }) => outlets >= minSources)
    .sort((a, b) => b.score - a.score)
    .map(({ event }) => event);
}
