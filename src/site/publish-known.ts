import type { Edits } from '../edit.ts';

/** Everyone can read it, like the styles, so it has only the ids of articles, which are hashes of their addresses. */
export const KNOWN_PATH = '/f/known.json';

/** What the editor has seen up to the last update. */
export interface Known {
  at: string;
  ids: string[];
}

export function known(edits: Edits, now: Date): Known {
  return { at: now.toISOString(), ids: [...new Set([...edits.events, ...edits.skipped].flatMap(e => e.read))] };
}
