// The last reading before the site is stored. `npm run proofread` prints every text of the home page's events that nobody
// has proofread, with the mistakes that a pattern finds. After reading them by docs/hebrew.md and correcting what is wrong,
// `npm run proofread -- done` marks them as read. `build-view` counts a text that was not read as a problem.
// `npm run proofread -- fix <file>` corrects texts: a JSON file of { "<slug>": { "<the old text>": "<the new text>" } }.
import type { Edits } from './edit.ts';
import { articleId } from './article.ts';
import { mistakes, textId, textsOf, unread } from './hebrew.ts';
import type { EventView } from './site/model.ts';
import { EDITS_FILE, NO_EDITS, readJson, SITE_FILE, writeJson } from './store.ts';

const [command, file] = process.argv.slice(2);
const edits = await readJson<Edits>(EDITS_FILE, NO_EDITS);
const views = (await readJson<EventView[]>(SITE_FILE, [])).filter(v => !v.later);
const shown = views.map(v => ({
  edit: edits.events.find(e => e.slug === v.slug)!,
  translated: Object.values(v.sides).flatMap(s => s.cards).filter(c => c.translated).map(c => articleId(c.url)),
}));

if (command === 'fix') {
  const fixes = await readJson<Record<string, Record<string, string>>>(file ?? '', {});
  let count = 0;
  for (const [slug, texts] of Object.entries(fixes)) {
    const edit = edits.events.find(e => e.slug === slug);
    if (!edit) throw new Error(`There is no event ${slug}`);
    for (const [old, text] of Object.entries(texts)) {
      if (!textsOf(edit).some(t => t.text === old)) throw new Error(`${slug} has no such text: ${old}`);
      const put = <T extends { text: string }>(list: T[] = []) => { for (const t of list) if (t.text === old) t.text = text; };
      if (edit.title === old) edit.title = text;
      for (const points of Object.values(edit.points)) put(points);
      if (edit.picture?.alt === old) edit.picture.alt = text;
      for (const [id, title] of Object.entries(edit.hebrew ?? {})) if (title === old) edit.hebrew![id] = text;
      if (edit.comparison) {
        put(edit.comparison.overview);
        if (edit.comparison.shared) put([edit.comparison.shared]);
        for (const d of edit.comparison.differences) {
          if (d.subject === old) d.subject = text;
          put(d.views);
        }
      }
      count++;
    }
  }
  await writeJson(EDITS_FILE, edits);
  console.log(`${count} texts corrected. Run "npm run build-view" to check them.`);
} else {
  let found = 0, left = 0;
  for (const { edit, translated } of shown) {
    const texts = unread(edit, translated);
    if (!texts.length) continue;
    console.log(`\n## ${edit.slug}`);
    for (const t of texts) {
      left++;
      console.log(`${t.part}: ${t.text}`);
      for (const why of mistakes(t)) {
        found++;
        console.log(`  ^ ${why}`);
      }
    }
  }
  if (command === 'done' && !found) {
    for (const { edit, translated } of shown) edit.proofread = textsOf(edit, translated).map(t => textId(t.text));
    await writeJson(EDITS_FILE, edits);
    console.log(`\n${left} texts are marked as proofread.`);
  } else {
    console.log(`\n${left} texts to read, ${found} mistakes found by a pattern${command === 'done' ? '. Nothing was marked' : ''}.`);
    if (found) process.exitCode = 1;
  }
}
