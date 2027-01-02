// Joins the events with what the editor wrote, into data/site.json (EventView[]). Problems are printed, and a
// summary with a problem is left out.
import type { Event } from './cluster.ts';
import { findFor, laterOf, problems, toView, unsummarised, untranslated, withLead, type Edit, type Edits } from './edit.ts';
import type { EventView } from './site/model.ts';
import { EDITS_FILE, EVENTS_FILE, NO_EDITS, readJson, SITE_FILE, writeJson } from './store.ts';

const EVENTS = 10;

const events = await readJson<Event[]>(EVENTS_FILE, []);
const edits = await readJson<Edits>(EDITS_FILE, NO_EDITS);
const views: EventView[] = [];
/** The events that a later one overtook. Their pages are built again, so that they lead to it. */
const overtaken: { view: EventView; by: Edit }[] = [];
const used = new Set<Edit>();
let failed = 0;
for (const event of events) {
  const edit = findFor(event, edits.events);
  // Two groups of articles can match one entry. The first, more widely covered one takes it.
  if (!edit || used.has(edit)) continue;
  used.add(edit);
  const by = laterOf(edit, edits.events);
  if (by) {
    if (problems(event, edit).every(p => p.part)) overtaken.push({ view: toView(event, edit), by });
    continue;
  }
  if (views.length === EVENTS) continue;
  const found = problems(event, edit);
  for (const p of found) console.log(`${edit.slug}, ${p.part ?? 'event'}: ${p.text}`);
  for (const group of unsummarised(event, edit)) console.log(`${edit.slug}, ${group}: no summary`);
  for (const a of untranslated(event, edit)) console.log(`${edit.slug}: no Hebrew headline, not shown: ${a.url}`);
  failed += found.length;
  if (found.every(p => p.part)) views.push(toView(event, edit));
}
if (new Set(views.map(v => v.slug)).size !== views.length) throw new Error('Two events have the same slug');
// An event whose later one is not on the home page is older still, and its page stays as it was stored.
const past = overtaken.flatMap(({ view, by }) => {
  const later = views.find(v => v.slug === by.slug);
  if (!later) return [];
  (later.earlier ??= []).push({ slug: view.slug, title: view.title });
  return [{ ...view, later: { slug: later.slug, title: later.title } }];
});
await writeJson(SITE_FILE, [...withLead(views), ...past]);
console.log(`${SITE_FILE}: ${views.length} events, ${past.length} overtaken, ${failed} problems`);
if (failed || !views.length) process.exitCode = 1;
