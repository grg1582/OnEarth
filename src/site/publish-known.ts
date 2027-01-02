import type { Article } from '../article.ts';
import { laterOf, type Edits } from '../edit.ts';

/** Everyone can read it, like the styles, so it has only the ids of articles, which are hashes of their addresses. */
export const KNOWN_PATH = '/f/known.json';

/** What the editor has seen up to the last update. */
export interface Known {
  /** The newest article then. A publish that changes only the design keeps it, so it does not put off the next update. */
  at: string;
  ids: string[];
  /** Those of `ids` whose event was overtaken by a later one, so it is not on the home page. */
  overtaken?: string[];
}

export function known(edits: Edits, articles: Pick<Article, 'publishedAt'>[], now: Date): Known {
  const at = articles.map(a => a.publishedAt).filter(t => t <= now.toISOString()).sort().at(-1) ?? now.toISOString();
  const overtaken = edits.events.filter(e => laterOf(e, edits.events)).flatMap(e => e.read.filter(id => !e.dropped?.includes(id)));
  return { at, ids: [...new Set([...edits.events, ...edits.skipped].flatMap(e => e.read))], overtaken };
}
