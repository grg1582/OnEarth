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

/** Builds events, with the most widely covered first: by number of groups, then of outlets, then of articles. */
export function toEvents(articles: Article[], clusters: number[][], minSources = 2): Event[] {
  return clusters
    .map((indexes) => {
      const list = indexes.map((i) => articles[i]!).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
      return {
        id: list[0]!.url,
        articles: list,
        sourceIds: [...new Set(list.map((a) => a.sourceId))],
        groups: [...new Set(list.map((a) => a.group))],
      };
    })
    .filter((e) => e.sourceIds.length >= minSources)
    .sort(
      (a, b) =>
        b.groups.length - a.groups.length ||
        b.sourceIds.length - a.sourceIds.length ||
        b.articles.length - a.articles.length,
    );
}
