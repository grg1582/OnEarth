import { articleId, type Article } from './article.ts';
import { center, cluster, findEvents, join, placeStories, rejoin, separate, toEvents } from './cluster.ts';
import type { Edits } from './edit.ts';
import { embed } from './embed.ts';
import { storyKey, type FrontStory } from './front-pages.ts';
import { GROUP_NAMES, LINK_ONLY, SOURCES } from './sources.ts';
import { ARTICLES_FILE, EDITS_FILE, EVENTS_FILE, FRONT_FILE, NO_EDITS, OPEN_STORIES_FILE, readJson, writeJson } from './store.ts';
import { isInScope } from './topic.ts';

/** The editor looks at this many stories of each home page. */
const MAIN_PLACES = 3;

const all = await readJson<Article[]>(ARTICLES_FILE, []);
// The group comes from the current ratings, not from when the article was saved.
const groups = new Map(SOURCES.map((s) => [s.id, s.group]));
const articles = all.filter(isInScope).flatMap((a) => {
  const group = groups.get(a.sourceId);
  return group ? [{ ...a, group }] : [];
});
if (articles.length === 0) throw new Error(`No articles in ${ARTICLES_FILE}. Run "npm run collect" first.`);

const front = await readJson<FrontStory[]>(FRONT_FILE, []);
const embedded = center(await embed([...articles.map((a) => `${a.title}. ${a.excerpt.slice(0, 200)}`), ...front.map((s) => s.title)]));
const vectors = embedded.slice(0, articles.length);
const at = new Map(articles.map((a, i) => [articleId(a.url), i]));
const indexes = (ids: string[]) => ids.flatMap((id) => at.get(id) ?? []);
const edits = await readJson<Edits>(EDITS_FILE, NO_EDITS);
const written = edits.events
  .map((e) => ({ kept: indexes(e.read.filter((id) => !e.dropped?.includes(id))), dropped: indexes(e.dropped ?? []) }));
// The editor found the event of these stories. Their articles belong to it too, and can be the only ones of their side.
const inFeed = new Map(articles.map((a, i) => [storyKey(a.url), i]));
const placed = front.flatMap((s) => {
  const target = at.get(edits.stories?.[articleId(s.url)] ?? '');
  const article = inFeed.get(storyKey(s.url));
  return target === undefined || article === undefined ? [] : [{ article, target }];
});
const joined = placed.reduce((all, { article, target }) => join(all, article, target), rejoin(cluster(vectors), written.map((w) => w.kept)));
const clusters = separate(joined, written);
const clusterOf = (id: string) => clusters.findIndex((c) => c.includes(at.get(id) ?? -1));
const chosen = new Map(Object.entries(edits.stories ?? {}).map(([story, article]) => [story, clusterOf(article)] as const).filter(([, n]) => n >= 0));
const found = findEvents(front, embedded.slice(articles.length), articles, vectors, clusters, chosen);
// Some sides have only links on an event, which the editor found.
const linkGroups = new Map([...SOURCES, ...LINK_ONLY].map((s) => [s.id, s.group]));
const linked = clusters.map((c) => edits.events.flatMap((e, n) => (written[n]!.kept.some((i) => c.includes(i)) ? (e.links ?? []).map((l) => linkGroups.get(l.sourceId)!) : [])));
const events = toEvents(articles, clusters, new Date(), placeStories(front, found, clusters), undefined, linked);
await writeJson(EVENTS_FILE, events);
// A main story in a group that is too small for an event may be another side of one that is on the list.
const inEvents = new Set(events.flatMap((e) => e.articles.map((a) => a.url)));
const isOpen = (s: FrontStory, i: number) => s.place <= MAIN_PLACES && !clusters[found[i] ?? -1]?.some((a) => inEvents.has(articles[a]!.url));
await writeJson(OPEN_STORIES_FILE, front.filter(isOpen));

const names = new Map(SOURCES.map((s) => [s.id, s.name]));
console.log(`${all.length} articles, ${articles.length} in scope, ${events.length} events from four outlets or more\n`);
for (const [i, e] of events.slice(0, Number(process.env.SHOW ?? 15)).entries()) {
  console.log(`${i + 1}. ${e.groups.map((g) => GROUP_NAMES[g]).join(', ')} | ${e.sourceIds.length} outlets, ${e.articles.length} articles`);
  console.log(`     Home pages: ${Object.entries(e.front).map(([id, place]) => `${names.get(id)} ${place}`).join(', ') || 'none'}`);
  for (const a of e.articles) console.log(`     ${names.get(a.sourceId)}: ${a.title}`);
}
