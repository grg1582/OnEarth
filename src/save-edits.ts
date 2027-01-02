// Adds data/draft.json, which the editor has just written, to data/edits.json, and prints its problems.
// In the draft an event is named by its number in data/brief.md. Fields that the draft leaves out are kept
// from the last run. In `from`, an article of `links` can be named by its address.
import { articleId } from './article.ts';
import type { Event } from './cluster.ts';
import { findFor, laterOf, problems, tooClose, tooLong, unsummarised, untranslated, type Edit, type Edits } from './edit.ts';
import type { FrontStory } from './front-pages.ts';
import { EDITS_FILE, EVENTS_FILE, FRONT_FILE, NO_EDITS, readJson, writeJson } from './store.ts';

interface Draft {
  /** `also` holds the numbers of other events in the brief that are the same story. Run `cluster` again to join them. */
  events: (Partial<Edit> & { number: number; also?: number[] })[];
  skipped?: { number: number; why: string }[];
  /** The number of the event that a home page story is about, by the id that the brief gives. */
  stories?: Record<string, number>;
}

const events = await readJson<Event[]>(EVENTS_FILE, []);
const saved = await readJson<Edits>(EDITS_FILE, NO_EDITS);
const draft = await readJson<Draft>('data/draft.json', { events: [] });
const eventAt = (n: number): Event => {
  const event = events[n - 1];
  if (!event) throw new Error(`There is no event ${n}`);
  return event;
};
const ids = (event: Event) => event.articles.map(a => articleId(a.url));
const current = new Set(events.flatMap(ids));

const out: Edits = {
  events: saved.events.filter(e => e.read.some(id => current.has(id))),
  skipped: saved.skipped.filter(s => s.read.some(id => current.has(id))),
};
for (const { number, why } of draft.skipped ?? []) out.skipped.push({ read: ids(eventAt(number)), why });
let failed = 0;
for (const { number, also = [], ...fields } of draft.events) {
  const parts = [number, ...also].map(eventAt);
  const event: Event = { ...parts[0]!, articles: parts.flatMap(e => e.articles) };
  const before = findFor(event, out.events);
  const edit = { points: {}, ...before, ...fields, read: ids(event) } as Edit;
  for (const point of [...Object.values(edit.points).flat(), ...edit.comparison?.overview ?? []]) {
    point.from = point.from.map(id => URL.canParse(id) ? articleId(id) : id);
  }
  // New links join the earlier ones. One that is about something else is taken out with `dropped`.
  const at = parts.flatMap(e => e.articles).map(a => a.publishedAt).sort().at(-1)!;
  const links = [...before?.links ?? [], ...(fields.links ?? []).filter(l => !before?.links?.some(b => b.url === l.url)).map(l => ({ ...l, at }))];
  edit.links = links.filter(l => !edit.dropped?.includes(articleId(l.url)));
  // The old comparison is of the old summaries.
  if (fields.points && !fields.comparison) delete edit.comparison;
  edit.hebrew = { ...before?.hebrew, ...fields.hebrew };
  out.events = [...out.events.filter(e => e !== before), edit];
  for (const p of problems(event, edit)) {
    failed++;
    console.log(`${edit.slug}, ${p.part ?? 'event'}: ${p.text}`);
  }
  for (const text of tooClose(event, edit)) {
    failed++;
    console.log(`${edit.slug}, ${text}`);
  }
  for (const group of tooLong(edit)) {
    failed++;
    console.log(`${edit.slug}, ${group}: rests on one article, so it needs one point of one sentence`);
  }
  for (const group of unsummarised(event, edit)) {
    failed++;
    console.log(`${edit.slug}, ${group}: no summary`);
  }
  for (const a of untranslated(event, edit)) {
    failed++;
    console.log(`${edit.slug}: no Hebrew headline: ${articleId(a.url)} ${a.title}`);
  }
}
for (const e of out.events) {
  if (!e.overtakenBy || laterOf(e, out.events)) continue;
  // Once the later event has no articles left, it is gone from the file.
  if (draft.events.some(d => d.overtakenBy === e.overtakenBy)) {
    failed++;
    console.log(`${e.slug}: overtakenBy is not the slug of a later event: ${e.overtakenBy}`);
  }
}
// A choice is kept for as long as the story is on the home page.
const onFront = new Set((await readJson<FrontStory[]>(FRONT_FILE, [])).map(s => articleId(s.url)));
const stories = Object.entries(draft.stories ?? {}).map(([id, number]): [string, string] => {
  if (!onFront.has(id)) throw new Error(`No home page has the story ${id}`);
  const event = eventAt(number);
  const dropped = findFor(event, out.events)?.dropped;
  return [id, ids(event).find(a => !dropped?.includes(a))!];
});
out.stories = Object.fromEntries([...Object.entries(saved.stories ?? {}).filter(([id]) => onFront.has(id)), ...stories]);
await writeJson(EDITS_FILE, out);
console.log(`${EDITS_FILE}: ${out.events.length} events, ${failed} problems`);
if (failed) process.exitCode = 1;
