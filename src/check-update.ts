// Says whether the site needs an update. It runs every ten minutes on GitHub (.github/workflows/watch.yml), after `collect`
// and `cluster`, without AI. An update is needed when at least NEW_EVENTS of the first TOP events of the outlets' news are
// stories that the editor has not seen yet. The site says which ones the editor has seen, in KNOWN_PATH. It only prints its
// answer: the scheduled task reads it every 45 minutes, and runs this by itself when GitHub has no fresh one (docs/update.md).
import { pathToFileURL } from 'node:url';
import { articleId } from './article.ts';
import type { Event } from './cluster.ts';
import { KNOWN_PATH, type Known } from './site/publish-known.ts';
import { EVENTS_FILE, readJson, writeJson } from './store.ts';

/** The top of the home page: the large event and the four below it. */
const TOP = 5;
const NEW_EVENTS = 1;
const REPORTED_FILE = 'data/reported.json';

/** When each article was first in an event that this check called new. */
type Reported = Record<string, string>;
const KEPT_IDS = 500;

/** The events at the top that have no article in common with what the editor has seen. */
export function newEvents(events: Event[], known: Pick<Known, 'ids'>): Event[] {
  const seen = new Set(known.ids);
  return events.slice(0, TOP).filter((e) => !e.articles.some((a) => seen.has(articleId(a.url))));
}

/**
 * The articles that an update has already had before it, by the time of the newest article on the site. The editor's order can
 * differ a little, and leave out an event that is in the first ones here, so an event asks for only one update.
 */
export function handled(reported: Reported, siteAt: string): string[] {
  return Object.keys(reported).filter((id) => Date.parse(reported[id]!) < Date.parse(siteAt));
}

async function main(): Promise<void> {
  const res = await fetch(new URL(KNOWN_PATH, process.env.SITE_URL), { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${KNOWN_PATH} answered ${res.status}`);
  const known = await res.json() as Known;
  const reported = await readJson<Reported>(REPORTED_FILE, {});
  const found = newEvents(await readJson<Event[]>(EVENTS_FILE, []), { ids: [...known.ids, ...handled(reported, known.at)] });
  console.log(`Last update: ${known.at}. New events in the first ${TOP}: ${found.length}`);
  // Without headlines, because the log of a public repository is public.
  for (const e of found) console.log(`- ${e.sourceIds.length} outlets, ${e.groups.length} sides`);
  const now = new Date().toISOString();
  const all: Reported = { ...Object.fromEntries(found.flatMap((e) => e.articles.map((a) => [articleId(a.url), now]))), ...reported };
  await writeJson(REPORTED_FILE, Object.fromEntries(Object.entries(all).sort(([, a], [, b]) => b.localeCompare(a)).slice(0, KEPT_IDS)));
  console.log(found.length < NEW_EVENTS ? 'No update is needed.' : 'An update is needed.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
