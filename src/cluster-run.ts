import type { Article } from './article.ts';
import { center, cluster, toEvents } from './cluster.ts';
import { embed } from './embed.ts';
import { GROUP_NAMES, SOURCES } from './sources.ts';
import { ARTICLES_FILE, EVENTS_FILE, readJson, writeJson } from './store.ts';
import { isInScope } from './topic.ts';

const all = await readJson<Article[]>(ARTICLES_FILE, []);
// The group comes from the current ratings, not from when the article was saved.
const groups = new Map(SOURCES.map((s) => [s.id, s.group]));
const articles = all.filter(isInScope).flatMap((a) => {
  const group = groups.get(a.sourceId);
  return group ? [{ ...a, group }] : [];
});
if (articles.length === 0) throw new Error(`No articles in ${ARTICLES_FILE}. Run "npm run collect" first.`);

const vectors = center(await embed(articles.map((a) => `${a.title}. ${a.excerpt.slice(0, 200)}`)));
const events = toEvents(articles, cluster(vectors), new Date());
await writeJson(EVENTS_FILE, events);

const names = new Map(SOURCES.map((s) => [s.id, s.name]));
console.log(`${all.length} articles, ${articles.length} in scope, ${events.length} events from two outlets or more\n`);
for (const [i, e] of events.slice(0, Number(process.env.SHOW ?? 15)).entries()) {
  console.log(`${i + 1}. ${e.groups.map((g) => GROUP_NAMES[g]).join(', ')} | ${e.sourceIds.length} outlets, ${e.articles.length} articles`);
  for (const a of e.articles) console.log(`     ${names.get(a.sourceId)}: ${a.title}`);
}
