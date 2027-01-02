// Builds the site from data/site.json and stores it where the Worker reads it.
// `npm run publish-site` sends it to Cloudflare. `npm run publish-site -- --local` is for `npm run dev`.
import { spawnSync } from 'node:child_process';
import type { Article } from '../article.ts';
import type { Edits } from '../edit.ts';
import { ARTICLES_FILE, EDITS_FILE, NO_EDITS, readJson, SITE_FILE, writeJson } from '../store.ts';
import { buildSite, type SiteFile } from './build.ts';
import { iconStyles } from './icons.ts';
import type { EventView, Past } from './model.ts';
import { known, KNOWN_PATH } from './publish-known.ts';

const where = process.argv.includes('--local') ? '--local' : '--remote';
const email = process.env.CONTACT_EMAIL;
if (!email) throw new Error('Set CONTACT_EMAIL, the address on the About page, in .env');
const events = await readJson<EventView[]>(SITE_FILE, []);
const edits = await readJson<Edits>(EDITS_FILE, NO_EDITS);
if (!events.length) throw new Error(`No events in ${SITE_FILE}. Run "npm run build-view" first.`);

const entry = (f: SiteFile) => ({
  key: `file:${f.path}`, metadata: { type: f.type, title: f.title }, expiration_ttl: f.days && f.days * 86_400,
  ...(typeof f.body === 'string' ? { value: f.body } : { value: f.body.toString('base64'), base64: true }),
});

async function store(name: string, entries: unknown[]): Promise<void> {
  const file = `data/publish-${name}.json`;
  await writeJson(file, entries);
  const { status } = spawnSync('npx', ['wrangler', 'kv', 'bulk', 'put', file, '--binding', 'SITE', where], { stdio: 'inherit' });
  if (status !== 0) throw new Error(`The ${name} were not stored`);
}

/** The events whose pages are stored. Only an answer that there is no list yet starts a new one, so that a failure cannot empty it. */
function storedArchive(): Past[] {
  const { status, stdout, stderr } = spawnSync('npx', ['wrangler', 'kv', 'key', 'get', 'archive', '--binding', 'SITE', where, '--text'], { encoding: 'utf8', maxBuffer: 1e8 });
  if (status === 0 && stdout.trim().startsWith('[')) return JSON.parse(stdout) as Past[];
  if (/404: Not Found|Value not found/.test(stdout + stderr)) return [];
  throw new Error(`The archive could not be read: ${stderr || stdout}`);
}

/** The files that are stored already. A file's name changes with its content, so these need no new write. */
function storedFiles(): Set<string> {
  const { status, stdout } = spawnSync('npx', ['wrangler', 'kv', 'key', 'list', '--binding', 'SITE', where, '--prefix', 'file:/'], { encoding: 'utf8', maxBuffer: 1e8 });
  try {
    if (status === 0) return new Set((JSON.parse(stdout.slice(stdout.indexOf('['))) as { name: string }[]).map(k => k.name));
  } catch { /* Then everything is stored again. */ }
  return new Set();
}

const { files, pages, archive } = await buildSite(events, { email, iconCss: await iconStyles(), archive: storedArchive() });
// The files go first, so that no page asks for one that is not there yet.
const already = storedFiles();
const added = files.map(entry).filter(e => !already.has(e.key));
if (added.length) await store('files', added);
await store('pages', [...pages.map(entry), { key: 'archive', value: JSON.stringify(archive) }, entry({ path: KNOWN_PATH, type: 'application/json', body: JSON.stringify(known(edits, await readJson<Article[]>(ARTICLES_FILE, []), new Date())) })]);
console.log(`Stored ${pages.length} pages and ${added.length} new files. The archive has ${archive.length - events.filter(e => !e.later).length} events besides those of the home page.`);
