// Joins the events with what the editor wrote, into data/site.json (EventView[]). Problems are printed, and a
// summary with a problem is left out.
import type { Event } from './cluster.ts';
import { findFor, problems, toView, unsummarised, untranslated, withLead, type Edit, type Edits } from './edit.ts';
import type { EventView } from './site/model.ts';
import { EDITS_FILE, EVENTS_FILE, NO_EDITS, readJson, SITE_FILE, writeJson } from './store.ts';

const EVENTS = 10;

const events = await readJson<Event[]>(EVENTS_FILE, []);
const edits = await readJson<Edits>(EDITS_FILE, NO_EDITS);
const views: EventView[] = [];
const used = new Set<Edit>();
let failed = 0;
for (const event of events) {
  if (views.length === EVENTS) break;
  const edit = findFor(event, edits.events);
  // Two groups of articles can match one entry. The first, more widely covered one takes it.
  if (!edit || used.has(edit)) continue;
  used.add(edit);
  const found = problems(event, edit);
  for (const p of found) console.log(`${edit.slug}, ${p.part ?? 'event'}: ${p.text}`);
  for (const group of unsummarised(event, edit)) console.log(`${edit.slug}, ${group}: no summary`);
  for (const a of untranslated(event, edit)) console.log(`${edit.slug}: no Hebrew headline, not shown: ${a.url}`);
  failed += found.length;
  if (found.every(p => p.part)) views.push(toView(event, edit));
}
if (new Set(views.map(v => v.slug)).size !== views.length) throw new Error('Two events have the same slug');
await writeJson(SITE_FILE, withLead(views));
console.log(`${SITE_FILE}: ${views.length} events, ${failed} problems`);
if (failed || !views.length) process.exitCode = 1;
