import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Article } from './article.ts';
import type { Edits } from './edit.ts';

export const ARTICLES_FILE = 'data/articles.json';
/** What the popular outlets show first (FrontStory[]). */
export const FRONT_FILE = 'data/front.json';
export const EVENTS_FILE = 'data/events.json';
/** Main stories of the home pages that belong to none of the events (FrontStory[]). The editor decides about them. */
export const OPEN_STORIES_FILE = 'data/open-stories.json';
/** What the editor wrote. */
export const EDITS_FILE = 'data/edits.json';
export const NO_EDITS: Edits = { events: [], skipped: [] };
/** What the pages show. */
export const SITE_FILE = 'data/site.json';
export const WINDOW_HOURS = 48;

export async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw e;
  }
}

export async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(`${file}.tmp`, JSON.stringify(value, null, 1));
  await rename(`${file}.tmp`, file);
}

/** Adds new articles to the saved ones and drops those that are older than the window. */
export function mergeArticles(saved: Article[], found: Article[], now: Date): Article[] {
  const oldest = now.getTime() - WINDOW_HOURS * 3_600_000;
  const byUrl = new Map(saved.map((a) => [a.url, a]));
  for (const a of found) {
    // Keep the first time that was seen: outlets such as Panet give only a rounded age.
    const before = byUrl.get(a.url);
    byUrl.set(a.url, before ? { ...a, publishedAt: before.publishedAt } : a);
  }
  return [...byUrl.values()]
    .filter((a) => Date.parse(a.publishedAt) >= oldest)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
