/** How close one of our sentences is to one text of an outlet. */
export interface Closeness {
  /** The longest run of words in a row that both have. */
  run: number;
  /** The words of that run. */
  shared: string;
  /** The part of our words that the source has in the same order, 0 to 1. A small change inside a sentence does not hide it. */
  order: number;
  /** For sorting. */
  score: number;
  words: number;
}

export type Level = 'high' | 'medium' | 'low';

/** Quotation marks are dropped, so that ארה"ב is one word. */
const words = (text: string): string[] => text.replace(/["'״׳“”„‘’]/g, '').match(/\d+(?:[.,:]\d+)*%?|\p{L}+/gu) ?? [];

/** Without a prefix such as ו, ש or ה, so that a changed prefix does not hide a copied word. */
const stem = (word: string): string => word.length > 3 ? word.replace(/^(?:ו?(?:כש|מה|של|[שהבלמכ])|ו)(?=\p{L}{3})/u, '') : word;

export function closeness(own: string, source: string): Closeness {
  const mine = words(own);
  const a = mine.map(stem);
  const b = words(source).map(stem);
  let run = 0, end = 0;
  let runs = new Array<number>(b.length + 1).fill(0);
  let common = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const nextRuns = new Array<number>(b.length + 1).fill(0);
    const nextCommon = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      if (same) nextRuns[j] = runs[j - 1]! + 1;
      nextCommon[j] = same ? common[j - 1]! + 1 : Math.max(common[j]!, nextCommon[j - 1]!);
      if (nextRuns[j]! > run) [run, end] = [nextRuns[j]!, i];
    }
    [runs, common] = [nextRuns, nextCommon];
  }
  const order = a.length ? common[b.length]! / a.length : 0;
  return { run, shared: mine.slice(end - run, end).join(' '), order, score: order + run / 10, words: a.length };
}

/** From this part of an outlet's text on, a whole summary is too close to it. */
export const MAX_TAKEN = 0.3;
/** In a shorter text, one set phrase would already be a large part. */
const MIN_TEXT = 20;

/** The part of an outlet's text that appears in our sentences in runs of three words or more. Headlines are usually too short to measure. */
export function taken(own: string[], source: string): number {
  const text = words(source).map(stem);
  if (text.length < MIN_TEXT) return 0;
  const mine = own.map(o => ` ${words(o).map(stem).join(' ')} `);
  const covered = new Set<number>();
  for (let i = 0; i + 3 <= text.length; i++) {
    const three = ` ${text.slice(i, i + 3).join(' ')} `;
    if (mine.some(m => m.includes(three))) for (const j of [i, i + 1, i + 2]) covered.add(j);
  }
  return covered.size / text.length;
}

/**
 * These limits are our own choice, not a rule of law: copyright has no number of words that is allowed.
 * A short sentence of names and facts shares many words with any report of them, so it needs more to count.
 */
export function level({ run, order, words: n }: Closeness): Level {
  if (run >= 7 || (n >= 12 && order >= 0.7) || (n >= 8 && order >= 0.85)) return 'high';
  if (run >= 5 || (n >= 6 && order >= 0.6)) return 'medium';
  return 'low';
}
