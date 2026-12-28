import { fetchSource } from './fetch-source.ts';
import { readFrontPages } from './front-pages.ts';
import { GROUP_NAMES, SOURCES } from './sources.ts';
import type { Article } from './article.ts';
import { ARTICLES_FILE, FRONT_FILE, mergeArticles, readJson, writeJson } from './store.ts';

const [front, results] = await Promise.all([readFrontPages(), Promise.all(SOURCES.map(fetchSource))]);
await writeJson(FRONT_FILE, front.stories);
const saved = await readJson<Article[]>(ARTICLES_FILE, []);
const merged = mergeArticles(saved, results.flatMap((r) => r.articles), new Date());
await writeJson(ARTICLES_FILE, merged);

for (const { source, articles, errors } of results) {
  const inWindow = merged.filter((a) => a.sourceId === source.id).length;
  console.log(`${GROUP_NAMES[source.group]}\t${source.name}\tread ${articles.length}\tlast 48h ${inWindow}\t${errors.join('; ')}`);
}
console.log(`Total: ${merged.length} articles`);
console.log([`Home pages: ${new Set(front.stories.map((s) => s.sourceId)).size} read`, ...front.errors].join('\n'));
if (results.every((r) => r.articles.length === 0)) process.exitCode = 1;
