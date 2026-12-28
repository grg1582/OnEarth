import { articleId, type Article } from './article.ts';
import { center, cluster, placeStories, rejoin, separate, toEvents } from './cluster.ts';
import type { Edits } from './edit.ts';
import { embed } from './embed.ts';
import type { FrontStory } from './front-pages.ts';
import { GROUP_NAMES, SOURCES } from './sources.ts';
import { ARTICLES_FILE, EDITS_FILE, EVENTS_FILE, FRONT_FILE, NO_EDITS, readJson, writeJson } from './store.ts';
import { isInScope } from './topic.ts';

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
const written = (await readJson<Edits>(EDITS_FILE, NO_EDITS)).events
  .map((e) => ({ kept: indexes(e.read.filter((id) => !e.dropped?.includes(id))), dropped: indexes(e.dropped ?? []) }));
const clusters = separate(rejoin(cluster(vectors), written.map((w) => w.kept)), written);
const places = placeStories(front, embedded.slice(articles.length), articles, vectors, clusters);
const events = toEvents(articles, clusters, new Date(), places);
await writeJson(EVENTS_FILE, events);

const names = new Map(SOURCES.map((s) => [s.id, s.name]));
console.log(`${all.length} articles, ${articles.length} in scope, ${events.length} events from four outlets or more\n`);
for (const [i, e] of events.slice(0, Number(process.env.SHOW ?? 15)).entries()) {
  console.log(`${i + 1}. ${e.groups.map((g) => GROUP_NAMES[g]).join(', ')} | ${e.sourceIds.length} outlets, ${e.articles.length} articles`);
  console.log(`     Home pages: ${Object.entries(e.front).map(([id, place]) => `${names.get(id)} ${place}`).join(', ') || 'none'}`);
  for (const a of e.articles) console.log(`     ${names.get(a.sourceId)}: ${a.title}`);
}
