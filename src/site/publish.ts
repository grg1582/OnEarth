// Builds the site from data/site.json and stores it where the Worker reads it.
// `npm run publish-site` sends it to Cloudflare. `npm run publish-site -- --local` is for `npm run dev`.
import { spawnSync } from 'node:child_process';
import { readJson, SITE_FILE, writeJson } from '../store.ts';
import { buildSite, type SiteFile } from './build.ts';
import { iconStyles } from './icons.ts';
import type { EventView } from './model.ts';
import { forecasts } from './weather.ts';

const where = process.argv.includes('--local') ? '--local' : '--remote';
const email = process.env.CONTACT_EMAIL;
if (!email) throw new Error('Set CONTACT_EMAIL, the address on the About page, in .env');
const events = await readJson<EventView[]>(SITE_FILE, []);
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

const { files, pages } = await buildSite(events, { email, iconCss: await iconStyles() });
// The files go first, so that no page asks for one that is not there yet.
await store('files', files.map(entry));
await store('pages', [{ key: 'weather', value: JSON.stringify(await forecasts()) }, ...pages.map(entry)]);
console.log(`Stored ${pages.length} pages and ${files.length} files`);
