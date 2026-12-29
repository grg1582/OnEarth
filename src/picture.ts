// Finds a freely licensed picture on Wikimedia Commons.
// `npm run picture -- search <words>` lists files with their sizes.
// `npm run picture -- category <name in English>` lists the files of a category. It works when the search is too busy.
// `npm run picture -- add <slug> <File:name> <alt text in Hebrew>` puts one in data/edits.json, with its author and
// licence, and writes data/picture-<slug>.webp to look at. It refuses a picture that another event has.
// `npm run picture -- focus <slug> <x> <y>` says where the middle of its subject is, in percent from the left and the top.
// `npm run picture -- part <slug> <left> <top> <width> <height>` keeps only a part of the file, in percent of it, such as
// a flag without the people beside it. Run it after "add" and before "focus", which then counts from the part.
// `npm run picture -- refresh` fetches again the pictures that were stored at a lower quality.
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import type { Edit, Edits } from './edit.ts';
import { EDITS_FILE, NO_EDITS, readJson, writeJson } from './store.ts';

const API = 'https://commons.wikimedia.org/w/api.php';
const HEADERS = { 'User-Agent': 'TmunaMleaBot/0.1 (news comparison site)' };
/** Licences that allow showing the picture beside its credit. */
const FREE = /^(CC0|CC BY(-SA)? \d|Public domain)/i;

/** The large picture of the home page is 1,448 pixels wide on a sharp screen, and shows a part of the file. */
const WIDTH = 1920;

interface Info {
  width: number;
  height: number;
  thumburl: string;
  url: string;
  descriptionurl: string;
  extmetadata: Record<string, { value: string } | undefined>;
}

async function query(params: Record<string, string>): Promise<{ title: string; index?: number; imageinfo?: Info[] }[]> {
  const search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: String(WIDTH), ...params,
  });
  let res = await fetch(`${API}?${search}`, { headers: HEADERS });
  if (res.status === 429) {
    // Commons asks to slow down, and says for how long.
    await new Promise(done => setTimeout(done, Math.min(60, Number(res.headers.get('retry-after')) || 10) * 1000));
    res = await fetch(`${API}?${search}`, { headers: HEADERS });
  }
  if (!res.ok) throw new Error(`Commons answered ${res.status}`);
  const { error, query: found } = await res.json() as { error?: { info: string }; query?: { pages?: [] } };
  if (error) throw new Error(`Commons: ${error.info}`);
  return found?.pages ?? [];
}

const plain = (html = '') => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

interface Part { left: number; top: number; width: number; height: number }

/** The picture as a data URL, no wider than WIDTH. Commons sends a file that is smaller than that as it is. */
async function download(info: Info, part?: Part): Promise<string> {
  const res = await fetch(part ? info.url : info.thumburl, { headers: HEADERS });
  if (!res.ok) throw new Error(`The picture answered ${res.status}`);
  let picture = sharp(await sharp(Buffer.from(await res.arrayBuffer())).rotate().toBuffer());
  if (part) {
    const { width, height } = await picture.metadata();
    picture = picture.extract({
      left: Math.round(width * part.left / 100), top: Math.round(height * part.top / 100),
      width: Math.floor(width * part.width / 100), height: Math.floor(height * part.height / 100),
    });
  }
  const webp = await picture
    .resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
  return `data:image/webp;base64,${webp.toString('base64')}`;
}

const bytes = (src: string) => Buffer.from(src.slice(src.indexOf(',') + 1), 'base64');
const size = (src: string) => `${Math.round(src.length / 1024)} KB`;

async function change(slug: string | undefined, how: (edit: Edit) => void | Promise<void>): Promise<void> {
  const edits = await readJson<Edits>(EDITS_FILE, NO_EDITS);
  const edit = edits.events.find(e => e.slug === slug);
  if (!edit) throw new Error(`No event ${slug}`);
  await how(edit);
  await writeJson(EDITS_FILE, edits);
}

const [command, ...args] = process.argv.slice(2);
if (command === 'search' || command === 'category') {
  const pages = await query(command === 'search'
    ? { generator: 'search', gsrnamespace: '6', gsrlimit: '12', gsrsearch: `filetype:bitmap ${args.join(' ')}` }
    : { generator: 'categorymembers', gcmtype: 'file', gcmlimit: '50', gcmtitle: `Category:${args.join(' ')}` });
  for (const p of pages.sort((a, b) => (a.index ?? 0) - (b.index ?? 0))) {
    const info = p.imageinfo?.[0];
    const meta = info?.extmetadata ?? {};
    const license = plain(meta.LicenseShortName?.value);
    if (FREE.test(license)) console.log(`${p.title} | ${info?.width}x${info?.height} | ${license} | ${plain(meta.DateTimeOriginal?.value)} | ${plain(meta.ImageDescription?.value).slice(0, 120)}`);
  }
} else if (command === 'add') {
  const [slug, title, ...alt] = args;
  const info = (await query({ titles: title ?? '' }))[0]?.imageinfo?.[0];
  if (!info || !alt.length) throw new Error('Usage: add <slug> <File:name> <alt text>');
  const meta = info.extmetadata;
  const license = plain(meta.LicenseShortName?.value);
  if (!FREE.test(license)) throw new Error(`Not a free licence: ${license}`);
  const user = (await readJson<Edits>(EDITS_FILE, NO_EDITS)).events.find(e => e.slug !== slug && e.picture?.page === info.descriptionurl);
  if (user) throw new Error(`${user.slug} has this picture. Choose another one.`);
  const src = await download(info);
  const author = plain(meta.Artist?.value) || 'לא ידוע';
  await change(slug, edit => {
    edit.picture = { src, alt: alt.join(' '), author, license, licenseUrl: meta.LicenseUrl?.value ?? info.descriptionurl, page: info.descriptionurl };
  });
  const file = `data/picture-${slug}.webp`;
  await writeFile(file, bytes(src));
  console.log(`${slug}: ${title}, ${author}, ${license}, ${info.width}x${info.height}, ${size(src)}. Look at ${file}, then run "focus".`);
} else if (command === 'focus') {
  const [slug, ...place] = args;
  const [x, y] = place.map(Number);
  if (place.length !== 2 || ![x, y].every(n => n! >= 0 && n! <= 100)) throw new Error('Usage: focus <slug> <x> <y>, from 0 to 100');
  await change(slug, edit => {
    if (!edit.picture) throw new Error(`${slug} has no picture`);
    edit.picture.focus = { x: x!, y: y! };
  });
} else if (command === 'part') {
  const [slug, ...numbers] = args;
  const [left, top, width, height] = numbers.map(Number) as [number, number, number, number];
  if (numbers.length !== 4 || !(left >= 0 && top >= 0 && width > 0 && height > 0 && left + width <= 100 && top + height <= 100)) {
    throw new Error('Usage: part <slug> <left> <top> <width> <height>, in percent of the file');
  }
  await change(slug, async edit => {
    if (!edit.picture) throw new Error(`${slug} has no picture`);
    const title = decodeURIComponent(edit.picture.page.split('/wiki/')[1] ?? '');
    const info = (await query({ titles: title }))[0]?.imageinfo?.[0];
    if (!info) throw new Error(`Commons has no ${title}`);
    const { focus: _, ...picture } = edit.picture;
    edit.picture = { ...picture, src: await download(info, { left, top, width, height }), part: true };
    await writeFile(`data/picture-${slug}.webp`, bytes(edit.picture.src));
  });
} else if (command === 'refresh') {
  const edits = await readJson<Edits>(EDITS_FILE, NO_EDITS);
  for (const { slug, picture } of edits.events) {
    if (!picture || picture.part) continue;
    const { width } = await sharp(bytes(picture.src)).metadata();
    const title = decodeURIComponent(picture.page.split('/wiki/')[1] ?? '');
    const info = (await query({ titles: title }))[0]?.imageinfo?.[0];
    if (!info || width >= Math.min(WIDTH, info.width)) continue;
    picture.src = await download(info);
    console.log(`${slug}: ${width} pixels wide before, ${size(picture.src)} now`);
  }
  await writeJson(EDITS_FILE, edits);
} else {
  throw new Error('Usage: search <words>, add <slug> <File:name> <alt text>, part <slug> <left> <top> <width> <height>, focus <slug> <x> <y>, or refresh');
}
