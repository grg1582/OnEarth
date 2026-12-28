import type { Article } from './article.ts';
import type { Group } from './sources.ts';

/** Two groups of articles join when their average similarity is at least this. */
export const THRESHOLD = 0.5;

export interface Event {
  /** The address of the event's first article, so that the key stays the same as reports are added. */
  id: string;
  articles: Article[];
  sourceIds: string[];
  groups: Group[];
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

/** An event is ranked by its coverage in this time, so that yesterday's story goes down by itself. */
const RANK_HOURS = 24;

/** Some outlets publish one article at two addresses. */
function withoutRepeats(articles: Article[]): Article[] {
  const seen = new Set<string>();
  return articles.filter((a) => {
    const key = `${a.sourceId} ${a.title}`;
    return !seen.has(key) && seen.add(key);
  });
}

/**
 * Builds events, with the most widely covered in the last day first: by number of outlets, then of groups,
 * then of articles. An event needs `minSources` outlets in that time.
 */
export function toEvents(articles: Article[], clusters: number[][], now: Date, minSources = 2): Event[] {
  const recent = now.getTime() - RANK_HOURS * 3_600_000;
  return clusters
    .map((indexes) => {
      const list = withoutRepeats(indexes.map((i) => articles[i]!).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)));
      const latest = list.filter((a) => Date.parse(a.publishedAt) >= recent);
      const event: Event = {
        id: list[0]!.url,
        articles: list,
        sourceIds: [...new Set(list.map((a) => a.sourceId))],
        groups: [...new Set(list.map((a) => a.group))],
      };
      const rank = [new Set(latest.map((a) => a.sourceId)).size, new Set(latest.map((a) => a.group)).size, latest.length] as const;
      return { event, rank };
    })
    .filter(({ rank }) => rank[0] >= minSources)
    .sort((a, b) => b.rank[0] - a.rank[0] || b.rank[1] - a.rank[1] || b.rank[2] - a.rank[2])
    .map(({ event }) => event);
}
