// Reads the live site as a reader and measures how close its own texts (titles, summaries, comparisons) are to the
// headlines and feed texts of the outlets. It is stricter than the check in `save-edits`: that one looks for the same
// words in a row, and this one also finds a sentence whose words were only changed a little or moved.
//   node src/check-closeness.ts [--state <folder>] [--json <file>] [--log <file>]
// Exit code 1: something is too close. 2: the check could not run. The outlets' headlines in the list of articles are
// shown as they are on purpose, so they are not measured. The full articles are never read.
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import type { Article } from './article.ts';
import { closeness, level, MAX_TAKEN, taken, type Closeness, type Level } from './closeness.ts';

const SITE = process.env.SITE_URL ?? 'https://news.tmuna-mlea.workers.dev';
const option = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? undefined : process.argv[i + 1];
};
const state = option('state') ?? '/mnt/project-files/site-state';

interface Finding extends Closeness { event: string; part: string; text: string; source: string; url: string; level: Level }

/** How much of one outlet's text is in the whole of one of our summaries. */
interface Whole { share: number; event: string; part: string; source: string; url: string }

const unescape = (s: string): string => s.replace(/<[^>]+>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
const all = (s: string, re: RegExp): string[] => [...s.matchAll(re)].map(m => unescape(m[1]!));

/** A browser with the statistics code is not counted as a reader. */
async function signIn(): Promise<string> {
  const cookies: string[] = [];
  for (const [path, file] of [['/stats', 'stats-code.txt'], ['/', 'entry-code.txt']] as const) {
    const code = (await readFile(`${state}/${file}`, 'utf8')).trim();
    const res = await fetch(SITE + path, {
      method: 'POST', redirect: 'manual', body: new URLSearchParams({ code }),
      headers: { cookie: cookies.join('; ') }, signal: AbortSignal.timeout(25_000),
    });
    cookies.push(...res.headers.getSetCookie().map(c => c.split(';')[0]!));
  }
  return cookies.join('; ');
}

async function main(): Promise<void> {
  const articles: Article[] = JSON.parse(await readFile(`${state}/articles.json`, 'utf8'));
  const byUrl = new Map(articles.map(a => [a.url, a]));
  const cookie = await signIn();
  const page = async (path: string): Promise<string> => {
    const res = await fetch(SITE + path, { headers: { cookie }, signal: AbortSignal.timeout(25_000) });
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return res.text();
  };
  const slugs = [...new Set([...(await page('/')).matchAll(/href="\/e\/([a-z0-9-]+)/g)].map(m => m[1]!))];
  if (!slugs.length) throw new Error('the home page has no events, or the entry code was refused');

  const found: Finding[] = [];
  const wholes: Whole[] = [];
  let most: Whole = { share: 0, event: '', part: '', source: '', url: '' };
  let texts = 0, cards = 0, withText = 0;
  for (const slug of slugs) {
    const html = await page(`/e/${slug}`);
    const list = html.slice(html.indexOf('data-articles'));
    // After the summaries comes the box with the counts, which has no sentences of ours.
    const story = html.slice(0, html.indexOf('<aside'));
    const links = [...list.matchAll(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>[\s\S]*?<h3>([\s\S]*?)<\/h3>/g)]
      .map(m => ({ url: unescape(m[1]!), title: unescape(m[2]!) }));
    const sources = links.map(l => {
      const a = byUrl.get(l.url);
      if (a?.excerpt) withText++;
      return { url: l.url, name: a?.sourceId ?? new URL(l.url).hostname, texts: [l.title, a?.title, a?.excerpt].filter(t => !!t) as string[] };
    });
    cards += links.length;
    const own = all(story, /<h1>([\s\S]*?)<\/h1>/g).map(text => ({ part: 'title', text }));
    for (const panel of story.split('role="tabpanel"').slice(1)) {
      const part = panel.match(new RegExp(`id="${slug}-([a-z]+)"`))?.[1] ?? '?';
      for (const text of [...all(panel, /<li>([\s\S]*?)<\/li>/g), ...all(panel, /<dd>([\s\S]*?)<\/dd>/g)]) own.push({ part, text });
    }
    // A summary can be too close as a whole when each of its sentences is not.
    for (const part of new Set(own.map(o => o.part))) {
      const mine = own.filter(o => o.part === part).map(o => o.text);
      for (const s of sources) for (const t of s.texts) {
        const share = taken(mine, t);
        if (share > most.share) most = { share, event: slug, part, source: s.name, url: s.url };
        if (share >= MAX_TAKEN) wholes.push({ share, event: slug, part, source: s.name, url: s.url });
      }
    }
    if (own.length < 2 || !sources.length) throw new Error(`${slug}: the page could not be read`);
    for (const { part, text } of own) {
      texts++;
      let best: Finding | undefined;
      for (const s of sources) for (const t of s.texts) {
        const c = closeness(text, t);
        if (!best || c.score > best.score) best = { ...c, level: level(c), event: slug, part, text, source: s.name + ': ' + t, url: s.url };
      }
      if (best) found.push(best);
    }
  }
  found.sort((a, b) => b.score - a.score);
  const count = (l: Level) => found.filter(f => f.level === l).length;
  console.log(`${new Date().toISOString()}: ${slugs.length} events, ${texts} texts, ${cards} articles (${withText} with their feed text)`);
  console.log(`too close: ${count('high')}, to look at: ${count('medium')}, own words: ${count('low')}, whole summaries too close: ${wholes.length}`);
  for (const f of found.filter(f => f.level !== 'low')) {
    console.log(`\n[${f.level}] ${f.event}, ${f.part}: ${f.run} words in a row, ${Math.round(f.order * 100)}% of the words in the same order\n  site:   ${f.text}\n  source: ${f.source}\n  shared: ${f.shared}\n  ${f.url}`);
  }
  const percent = (n: number) => `${Math.round(n * 100)}%`;
  console.log(`\nmost of one outlet's text in one summary: ${percent(most.share)} (${most.event}, ${most.part}, ${most.source})`);
  for (const w of wholes) console.log(`[high] ${w.event}, ${w.part}: has ${percent(w.share)} of the text of ${w.source}\n  ${w.url}`);
  const file = option('json');
  if (file) await writeFile(file, JSON.stringify({ at: new Date().toISOString(), events: slugs.length, texts, cards, withText, most, wholes, found }, null, 1));
  const log = option('log');
  if (log) await appendFile(log, JSON.stringify({
    at: new Date().toISOString(), events: slugs.length, texts, high: count('high'), medium: count('medium'), wholes: wholes.length,
    longestRun: Math.max(...found.map(f => f.run)), mostOfOneText: Math.round(most.share * 100),
    tooClose: [...found.filter(f => f.level === 'high').map(f => ({ event: f.event, part: f.part, text: f.text, url: f.url })), ...wholes],
  }) + '\n');
  if (count('high') || wholes.length) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  console.error(`The check did not run: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 2;
}
