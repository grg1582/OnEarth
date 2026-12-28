import { mkdir, readFile, writeFile } from 'node:fs/promises';

/**
 * The icon each outlet gives for its own site. They are read when the site is built and are not
 * committed. An outlet that is not listed, or cannot be read, is shown by its name.
 */
const ICONS: Record<string, string> = {
  srugim: 'https://www.srugim.co.il/assets/images/logo/apple-touch-icon.png',
  kipa: 'https://www.kipa.co.il/favicons/apple-touch-icon.png',
  ynet: 'https://www.ynet.co.il/images/favicon/favicon_1.ico',
  n12: 'https://rcs.mako.co.il/images/N12favicon/favicon.ico',
  maariv: 'https://www.maariv.co.il/favicon.png',
  haaretz: 'https://www.haaretz.co.il/v2/htz-bucket/static/favicon.ico',
  themarker: 'https://www.themarker.com/v2/tm-bucket/static/favicon.ico',
  hamakom: 'https://i0.wp.com/www.ha-makom.co.il/wp-content/uploads/2024/04/cropped-Untitled-design-4.png?fit=192%2C192&ssl=1',
  kikar: 'https://www.kikar.co.il/assets/images/logo/kikar-180.png',
  jdn: 'https://www.jdn.co.il/wp-content/uploads/2022/01/logosite-150x150.png',
  i24: 'https://www.i24news.tv/images/apple-touch-icon.png',
  walla: 'https://www.walla.co.il/favicon.ico',
  globes: 'https://res.cloudinary.com/globes/image/upload/v1756624496/Digital/icons/favicon2019-he-1_mhxxws.png?ver=1',
  calcalist: 'https://www.calcalist.co.il/favicon.ico',
  hamechadesh: 'https://hm-news.co.il/wp-content/uploads/2026/06/cropped-hm-icon-1-192x192.png',
  ashams: 'https://www.ashams.com/assets/favicon-48x48.png',
  arab48: 'https://data.arab48.com/assets/images/appIcon-192x192.png',
  panet: 'https://panet.com/favicon.ico',
  kularab: 'https://static.kul-alarab.com/assets/img/logos/apple-icon-180x180.png?v=7',
};
const DIR = '.cache/icons';

function imageType(b: Buffer): string | undefined {
  if (b.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
  if (b.subarray(0, 4).toString('hex') === '00000100') return 'image/x-icon';
  if (b.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return undefined;
}

async function load(id: string, url: string): Promise<Buffer> {
  const file = `${DIR}/${id}`;
  try {
    return await readFile(file);
  } catch {
    const res = await fetch(url, { headers: { 'User-Agent': 'TmunaMlea/0.1 (site icon)' }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = Buffer.from(await res.arrayBuffer());
    if (!imageType(body)) throw new Error('not an image');
    await writeFile(file, body);
    return body;
  }
}

/** Style rules that put each outlet's icon on its `.src-<id>` circle and hide the name under it. */
export async function iconStyles(): Promise<string> {
  await mkdir(DIR, { recursive: true });
  const rules = await Promise.all(Object.entries(ICONS).map(async ([id, url]) => {
    try {
      const body = await load(id, url);
      return `.src-${id}{background-image:url(data:${imageType(body)};base64,${body.toString('base64')});color:transparent}`;
    } catch (error) {
      console.warn(`icon ${id}: ${error instanceof Error ? error.message : error}`);
      return '';
    }
  }));
  return rules.join('\n');
}
