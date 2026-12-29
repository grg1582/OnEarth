// Says whether the site needs an update before the next fixed one, and starts it. It runs every ten minutes on GitHub
// (.github/workflows/watch.yml), after `collect` and `cluster`, without AI. An update starts when at least NEW_EVENTS of the
// first TOP events of the outlets' news are stories that the editor has not seen yet. The site says which ones the editor has
// seen, in KNOWN_PATH. Without FIRE_TOKEN it only prints its answer.
// FORCE=true starts one in any case, to see that the token works.
import { pathToFileURL } from 'node:url';
import { articleId } from './article.ts';
import type { Event } from './cluster.ts';
import { KNOWN_PATH, type Known } from './site/publish-known.ts';
import { EVENTS_FILE, readJson, writeJson } from './store.ts';

/** The top of the home page: the large event and the four below it. */
const TOP = 5;
const NEW_EVENTS = 1;
/** Time for a started update to finish, and for the site to stay as it is. */
const MIN_MINUTES = 30;
/** The fixed updates, in Israel's time. Change them together with the scheduled tasks. */
const FIXED = ['00:00', '06:30', '08:00', '10:30', '13:00', '16:00', '17:00', '19:00', '20:30', '22:00'];
/** Not so soon before a fixed update, because that one will bring the new events too. */
const MINUTES_BEFORE_FIXED = 15;
const FIRED_FILE = 'data/fired.json';

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** When an update was last started, and the articles of the events that it was started for. */
interface Fired {
  at?: string;
  ids?: string[];
}
const KEPT_IDS = 500;

/** The events at the top that have no article in common with what the editor has seen. */
export function newEvents(events: Event[], known: Pick<Known, 'ids'>): Event[] {
  const seen = new Set(known.ids);
  return events.slice(0, TOP).filter((e) => !e.articles.some((a) => seen.has(articleId(a.url))));
}

/** Why no update can start now, or undefined when one can. */
export function reasonToWait(now: Date, updatedAt: string, firedAt?: string): string | undefined {
  const since = (at: string) => (now.getTime() - Date.parse(at)) / 60_000;
  if (since(updatedAt) < MIN_MINUTES) return 'the site was updated a short time ago';
  if (firedAt && since(firedAt) < MIN_MINUTES) return 'an update was started a short time ago';
  const clock = minutesOf(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' }).format(now));
  for (const time of FIXED) {
    const until = (minutesOf(time) - clock + 1440) % 1440;
    if (until <= MINUTES_BEFORE_FIXED) return `the update of ${time} is about to start`;
    if (1440 - until < MIN_MINUTES && since(updatedAt) > 1440 - until) return `the update of ${time} is running`;
  }
  return undefined;
}

async function main(): Promise<void> {
  const res = await fetch(new URL(KNOWN_PATH, process.env.SITE_URL), { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${KNOWN_PATH} answered ${res.status}`);
  const known = await res.json() as Known;
  const fired = await readJson<Fired>(FIRED_FILE, {});
  // The editor's order can differ a little, and leave out an event that is in the first ones here. It starts only one update.
  const found = newEvents(await readJson<Event[]>(EVENTS_FILE, []), { ids: [...known.ids, ...fired.ids ?? []] });
  console.log(`Last update: ${known.at}. New events in the first ${TOP}: ${found.length}`);
  // Without headlines, because the log of a public repository is public.
  for (const e of found) console.log(`- ${e.sourceIds.length} outlets, ${e.groups.length} sides`);
  const { FIRE_URL, FIRE_TOKEN, FORCE } = process.env;
  const force = FORCE === 'true';
  if (found.length < NEW_EVENTS && !force) return console.log('No update is needed.');
  const now = new Date();
  const wait = reasonToWait(now, known.at, fired.at);
  if (wait && !force) return console.log(`An update is needed, but ${wait}.`);
  if (!FIRE_URL || !FIRE_TOKEN) return console.log('An update is needed, but FIRE_URL or FIRE_TOKEN is not set, so none was started.');
  const answer = await fetch(FIRE_URL, {
    method: 'POST', body: '{}', signal: AbortSignal.timeout(30_000),
    headers: { authorization: `Bearer ${FIRE_TOKEN}`, 'anthropic-beta': 'experimental-cc-routine-2026-04-01', 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
  });
  // The answer names a private session, so it stays out of the log too.
  if (!answer.ok) throw new Error(`The update could not be started: ${answer.status}`);
  const ids = found.flatMap((e) => e.articles.map((a) => articleId(a.url)));
  await writeJson(FIRED_FILE, { at: now.toISOString(), ids: [...ids, ...fired.ids ?? []].slice(0, KEPT_IDS) } satisfies Fired);
  console.log('An update was started.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
