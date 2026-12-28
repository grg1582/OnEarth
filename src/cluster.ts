import type { Article } from './article.ts';
import { storyKey, type FrontStory } from './front-pages.ts';
import type { Group } from './sources.ts';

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

/** An event's coverage is counted in this time, so that yesterday's story goes down by itself. */
const RANK_HOURS = 24;

/**
 * Finds the event of each home page story, as an index into `clusters`: by its address, or else by the headlines
 * that are closest to its own.
 */
export function placeStories(
  stories: FrontStory[], storyVectors: Float32Array[], articles: Article[], vectors: Float32Array[], clusters: number[][],
): Record<string, number>[] {
  const places: Record<string, number>[] = clusters.map(() => ({}));
  const at = new Map(clusters.flatMap((c, n) => c.map((i) => [storyKey(articles[i]!.url), n] as const)));
  const dot = (a: Float32Array, b: Float32Array) => a.reduce((sum, x, k) => sum + x * b[k]!, 0);
  for (const [s, story] of stories.entries()) {
    let found = at.get(storyKey(story.url));
    if (found === undefined) {
      const close = clusters.map((c) => {
        const nearest = c.map((i) => dot(storyVectors[s]!, vectors[i]!)).sort((a, b) => b - a).slice(0, 3);
        return nearest.reduce((sum, x) => sum + x, 0) / nearest.length;
      });
      const best = close.reduce((b, x, n) => (x > close[b]! ? n : b), 0);
      if ((close[best] ?? 0) >= STORY_THRESHOLD) found = best;
    }
    if (found === undefined) continue;
    const event = places[found]!;
    event[story.sourceId] = Math.min(event[story.sourceId] ?? Infinity, story.place);
  }
  return places;
}

/** The main story of a home page gives an event 1, the second gives 1/2, the third 1/3, and so on. */
export const frontScore = (front: Record<string, number>) => Object.values(front).reduce((sum, place) => sum + 1 / place, 0);

/** Some outlets publish one article at two addresses. */
function withoutRepeats(articles: Article[]): Article[] {
  const seen = new Set<string>();
  return articles.filter((a) => {
    const key = `${a.sourceId} ${a.title}`;
    return !seen.has(key) && seen.add(key);
  });
}

/**
 * Builds events, in the order of the site: first the ones that are highest on the home pages of the popular
 * outlets. The rest, and equal ones, go by the coverage of the last day: number of outlets, then of groups,
 * then of articles. An event needs `minSources` outlets in that time, or on
 * their home pages now, because with fewer there is little to compare. `places` comes from placeStories.
 */
export function toEvents(articles: Article[], clusters: number[][], now: Date, places: Record<string, number>[] = [], minSources = 4): Event[] {
  const recent = now.getTime() - RANK_HOURS * 3_600_000;
  return clusters
    .map((indexes, n) => {
      const list = withoutRepeats(indexes.map((i) => articles[i]!).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)));
      const latest = list.filter((a) => Date.parse(a.publishedAt) >= recent);
      const event: Event = {
        id: list[0]!.url,
        articles: list,
        sourceIds: [...new Set(list.map((a) => a.sourceId))],
        groups: [...new Set(list.map((a) => a.group))],
        front: places[n] ?? {},
      };
      const rank = [
        frontScore(event.front), new Set([...latest.map((a) => a.sourceId), ...Object.keys(event.front)]).size, new Set(latest.map((a) => a.group)).size, latest.length,
      ] as const;
      return { event, rank };
    })
    .filter(({ rank }) => rank[1] >= minSources)
    .sort((a, b) => b.rank[0] - a.rank[0] || b.rank[1] - a.rank[1] || b.rank[2] - a.rank[2] || b.rank[3] - a.rank[3])
    .map(({ event }) => event);
}
