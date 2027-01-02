// Writes data/brief.md: what the editor has to read before writing. An event that has not changed since the
// last run takes one line.
import { writeFile } from 'node:fs/promises';
import { articleId, type Article } from './article.ts';
import type { Event } from './cluster.ts';
import { findFor, laterOf, problems, tooLong, unsummarised, untranslated, type Edits } from './edit.ts';
import type { FrontStory } from './front-pages.ts';
import { GROUP_NAMES, LINK_ONLY, SOURCES, type Group } from './sources.ts';
import { ARTICLES_FILE, EDITS_FILE, EVENTS_FILE, NO_EDITS, OPEN_STORIES_FILE, readJson } from './store.ts';

/** More than the site shows, because some events are skipped. */
const EVENTS = 14;
const names = new Map([...SOURCES, ...LINK_ONLY].map(s => [s.id, s.name]));

const all = await readJson<Event[]>(EVENTS_FILE, []);
const events = all.slice(0, EVENTS);
const edits = await readJson<Edits>(EDITS_FILE, NO_EDITS);

const EXCERPT_LENGTH = 300;

/** The articles come oldest first. The short text is given for the oldest and the newest article of each outlet that have one. */
function lines(articles: Article[], excerpts = true): string {
  const withText = articles.filter(a => excerpts && a.excerpt);
  const oldest = new Map([...withText].reverse().map(a => [a.sourceId, a]));
  const newest = new Map(withText.map(a => [a.sourceId, a]));
  return articles.map(a => {
    const excerpt = oldest.get(a.sourceId) === a || newest.get(a.sourceId) === a ? ` | ${a.excerpt.replace(/\s+/g, ' ').slice(0, EXCERPT_LENGTH)}` : '';
    return `- [${articleId(a.url)}] ${names.get(a.sourceId)}: ${a.title}${excerpt}`;
  }).join('\n');
}
const byGroup = (articles: Article[], excerpts?: boolean) => (Object.keys(GROUP_NAMES) as Group[])
  .map(g => [g, articles.filter(a => a.group === g)] as const)
  .filter(([, list]) => list.length)
  .map(([g, list]) => `${g}\n${lines(list, excerpts)}`)
  .join('\n');

const out = events.map((event, i) => {
  const head = `## ${i + 1}. ${event.groups.length} groups, ${event.sourceIds.length} outlets, ${event.articles.length} articles`;
  const skipped = findFor(event, edits.skipped);
  const edit = findFor(event, edits.events);
  if (skipped && !edit) return `${head}\nSkipped: ${skipped.why}`;
  if (!edit) return `${head}\nNew\n${byGroup(event.articles)}`;
  const read = new Set(edit.read);
  const added = event.articles.filter(a => !read.has(articleId(a.url)));
  const later = laterOf(edit, edits.events);
  if (later) return [head, `Written as ${edit.slug}, and overtaken by ${later.slug}: it is off the home page and needs no writing.`, ...added.length ? ['New articles. Move those that are about the later event:', byGroup(added, false)] : []].join('\n');
  const todo = [
    ...problems(event, edit).map(p => `- ${p.part ?? 'event'}: ${p.text}`),
    ...tooLong(edit).map(g => `- ${g}: rests on one article, so it needs one point of one sentence`),
    ...unsummarised(event, edit).map(g => `- ${g}: no summary`),
    ...untranslated(event, edit).filter(a => read.has(articleId(a.url))).map(a => `- no Hebrew headline: ${articleId(a.url)}`),
  ];
  const title = `Written as ${edit.slug}: ${edit.title}`;
  if (!added.length && !todo.length) return `${head}\n${title}\nNo change`;
  // The comparison is written from the summaries and from every headline, so the editor needs them all.
  const summaries = Object.entries(edit.points).flatMap(([g, points]) => points.map(p => `- ${g}: ${p.text}`));
  const earlier = event.articles.filter(a => read.has(articleId(a.url)) && !edit.dropped?.includes(articleId(a.url)));
  const links = (edit.links ?? []).map(l => `- [${articleId(l.url)}] ${names.get(l.sourceId)}: ${l.title}`);
  return [head, title, ...summaries.length ? ['Summaries:', ...summaries] : [], ...todo.length ? ['Problems:', ...todo] : [], ...added.length ? ['New articles:', byGroup(added)] : [],
    ...earlier.length ? ['Earlier headlines:', byGroup(earlier, false)] : [], ...links.length ? ['Links, headline only:', ...links] : []].join('\n');
});
const stories = await readJson<FrontStory[]>(OPEN_STORIES_FILE, []);
// The article pages are not opened. What the outlet's own feed says about the story is enough, when the feed has it.
const collected = new Map((await readJson<Article[]>(ARTICLES_FILE, [])).map(a => [articleId(a.url), a]));
const open = stories.map((s) => {
  const excerpt = collected.get(articleId(s.url))?.excerpt.replace(/\s+/g, ' ').slice(0, EXCERPT_LENGTH);
  return `- [${articleId(s.url)}] ${names.get(s.sourceId)}, place ${s.place}: ${s.title}${excerpt ? ` | ${excerpt}` : ''}`;
});
if (open.length) {
  // A main story can lift an event that stands lower. Two headlines are enough to know it.
  out.push(`## Other events, only for placing the main stories below\n${all.slice(EVENTS).map((e, i) => `${EVENTS + i + 1}. ${e.articles.slice(0, 2).map(a => a.title).join(' | ')}`).join('\n')}`);
  out.push(`## Main stories of home pages that belong to no event\n${open.join('\n')}`);
}
await writeFile('data/brief.md', `${out.join('\n\n')}\n`);
console.log(`data/brief.md: ${events.length} events, ${out.filter(t => /\nNew\n/.test(t)).length} new, ${out.filter(t => t.endsWith('\nNo change')).length} unchanged, ${open.length} main stories without an event`);
