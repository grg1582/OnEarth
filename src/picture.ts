// Finds a freely licensed picture on Wikimedia Commons.
// `npm run picture -- search <words>` lists files. `npm run picture -- add <slug> <File:name> <alt text in Hebrew>`
// puts one in data/edits.json, with its author and licence.
import type { Edits } from './edit.ts';
import { EDITS_FILE, NO_EDITS, readJson, writeJson } from './store.ts';

const API = 'https://commons.wikimedia.org/w/api.php';
const HEADERS = { 'User-Agent': 'TmunaMleaBot/0.1 (news comparison site)' };
/** Licences that allow showing the picture beside its credit. */
const FREE = /^(CC0|CC BY(-SA)? \d|Public domain)/i;

interface Info {
  thumburl: string;
  descriptionurl: string;
  extmetadata: Record<string, { value: string } | undefined>;
}

async function query(params: Record<string, string>): Promise<{ title: string; index?: number; imageinfo?: Info[] }[]> {
  const search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960', ...params,
  });
  let res = await fetch(`${API}?${search}`, { headers: HEADERS });
  if (res.status === 429) {
    // Commons asks to slow down, and says for how long.
    await new Promise(done => setTimeout(done, Math.min(60, Number(res.headers.get('retry-after')) || 10) * 1000));
    res = await fetch(`${API}?${search}`, { headers: HEADERS });
  }
  if (!res.ok) throw new Error(`Commons answered ${res.status}`);
  return ((await res.json()) as { query?: { pages?: [] } }).query?.pages ?? [];
}

const plain = (html = '') => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const [command, ...args] = process.argv.slice(2);
if (command === 'search') {
  const pages = await query({ generator: 'search', gsrnamespace: '6', gsrlimit: '12', gsrsearch: `filetype:bitmap ${args.join(' ')}` });
  for (const p of pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0))) {
    const meta = p.imageinfo?.[0]?.extmetadata ?? {};
    const license = plain(meta.LicenseShortName?.value);
    if (FREE.test(license)) console.log(`${p.title} | ${license} | ${plain(meta.DateTimeOriginal?.value)} | ${plain(meta.ImageDescription?.value).slice(0, 120)}`);
  }
} else if (command === 'add') {
  const [slug, title, ...alt] = args;
  const edits = await readJson<Edits>(EDITS_FILE, NO_EDITS);
  const edit = edits.events.find(e => e.slug === slug);
  const info = (await query({ titles: title ?? '' }))[0]?.imageinfo?.[0];
  if (!edit || !info || !alt.length) throw new Error('Usage: add <slug> <File:name> <alt text>');
  const meta = info.extmetadata;
  const license = plain(meta.LicenseShortName?.value);
  if (!FREE.test(license)) throw new Error(`Not a free licence: ${license}`);
  const image = await fetch(info.thumburl, { headers: HEADERS });
  if (!image.ok) throw new Error(`The picture answered ${image.status}`);
  const type = image.headers.get('content-type') ?? 'image/jpeg';
  edit.picture = {
    src: `data:${type};base64,${Buffer.from(await image.arrayBuffer()).toString('base64')}`,
    alt: alt.join(' '), author: plain(meta.Artist?.value) || 'לא ידוע', license,
    licenseUrl: meta.LicenseUrl?.value ?? info.descriptionurl, page: info.descriptionurl,
  };
  await writeJson(EDITS_FILE, edits);
  console.log(`${slug}: ${title}, ${edit.picture.author}, ${license}, ${Math.round(edit.picture.src.length / 1024)} KB`);
} else {
  throw new Error('Usage: search <words>, or add <slug> <File:name> <alt text>');
}
