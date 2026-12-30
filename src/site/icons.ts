import { mkdir, readFile, writeFile } from 'node:fs/promises';

/**
 * The icon each outlet gives for its own site, or for its app when the site's icon is tiny or cannot be read.
 * They are read when the site is built and are not committed. An outlet that is not listed, or cannot be read,
 * is shown by its name.
 */
const ICONS: Record<string, string> = {
  now14: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/7d/9f/b0/7d9fb098-abb4-8c2d-2dc4-eefd815632d2/AppIcon-0-0-1x_U007epad-0-1-85-220.png/128x128bb.jpg',
  israelhayom: 'https://play-lh.googleusercontent.com/0Gh4sUm9NiaJb8dHQp37wPitwE69c7wR2NMS4O_TipXWZTn0cRxk8-n8eMGr7JoLMGpIfIp8wZn2CSx_I9uIgQ=w128',
  inn: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/26/8b/3c/268b3ccc-119a-0e47-f04c-0493d661d5ce/AppIconHeb-0-0-1x_U007ephone-0-1-0-85-220.png/128x128bb.jpg',
  srugim: 'https://www.srugim.co.il/assets/images/logo/apple-touch-icon.png',
  kipa: 'https://play-lh.googleusercontent.com/vTMOKVaFXoxmlnvX6sE03ut34Mv175QxaXnm2JNqT--2BByz_9CmCm_Oal09zlBWdjXmNQkDoNmC49whO51fUkU=w128',
  walla: 'https://www.walla.co.il/favicon.ico',
  ynet: 'https://www.ynet.co.il/images/favicon/favicon_1.ico',
  n12: 'https://play-lh.googleusercontent.com/lGwWlJl-4ssL8VBgKMeC2TBglsIf729vIc5n_TsBZS4BkBiQDxq9ruw6bycCMp9UTKsoeKemxSZ7wYHw80Qo=w128',
  maariv: 'https://www.maariv.co.il/favicon.png',
  calcalist: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/84/3a/d1/843ad15a-218f-901e-6449-bc3720e829b1/AppIcon-0-0-1x_U007ephone-0-1-0-85-220.jpeg/128x128bb.jpg',
  globes: 'https://res.cloudinary.com/globes/image/upload/v1756624496/Digital/icons/favicon2019-he-1_mhxxws.png?ver=1',
  i24: 'https://www.i24news.tv/images/apple-touch-icon.png',
  haaretz: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/b6/c7/67/b6c76705-f578-adea-bdf9-1030f98cd89d/htz_icon-0-0-1x_U007ephone-0-1-0-85-220.png/128x128bb.jpg',
  themarker: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/fd/24/90/fd2490ca-27f7-7c1d-aa22-b84b6255d7fb/themarker_icon-0-0-1x_U007ephone-0-1-0-sRGB-85-220.png/128x128bb.jpg',
  reshet13: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/67/d1/aa/67d1aa8b-dd89-bcb3-cbcc-96387eb2b4b8/AppIcon-0-0-1x_U007epad-0-1-0-sRGB-85-220.png/128x128bb.jpg',
  davar: 'https://play-lh.googleusercontent.com/UQUwb0bEaASZ0Qu7-yxrny61CgPv0rqp5C-fKZZ8qXiBbyiyveI5bW0gylGaRKOAB0bueJM61j49eFII0g418w=w128',
  hamakom: 'https://i0.wp.com/www.ha-makom.co.il/wp-content/uploads/2024/04/cropped-Untitled-design-4.png?fit=192%2C192&ssl=1',
  zoha: 'https://i0.wp.com/zoha.org.il/wp-content/uploads/2020/11/%D7%96%D7%95-%D7%94%D7%93%D7%A8%D7%9A.png?fit=192%2C192&ssl=1',
  kikar: 'https://www.kikar.co.il/assets/images/logo/kikar-180.png',
  jdn: 'https://play-lh.googleusercontent.com/03JaVGQDPKYIiswsFh7JawszcGgJVlHU62GX_of1W4RmTaA0m8yenG19BSxE3oS9qsw3Bjj8NujVcj8vJBTf7zY=w128',
  kolhai: 'https://www.emess.co.il/favicon.ico',
  kore: 'https://www.kore.co.il/themes/HDB/images/logo.png',
  hamechadesh: 'https://hm-news.co.il/wp-content/uploads/2026/06/cropped-hm-icon-1-192x192.png',
  arab48: 'https://data.arab48.com/assets/images/appIcon-192x192.png',
  panet: 'https://panet.com/favicon.ico',
  kularab: 'https://static.kul-alarab.com/assets/img/logos/apple-icon-180x180.png?v=7',
  ashams: 'https://ashams.com/assets/images/icon-192.png',
  sonara: 'https://sonara.net/wp-content/uploads/2022/09/cropped-logo-01-192x192.png',
};
/** Icons whose corners or sides would be cut off by the circle. They are shown whole, on white. */
const WHOLE = new Set(['jdn', 'kore', 'hamechadesh', 'sonara', 'hamakom', 'kolhai', 'zoha']);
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
      return `.src-${id}{background-image:url(data:${imageType(body)};base64,${body.toString('base64')});${WHOLE.has(id) ? 'background-size:78%;background-origin:border-box;' : ''}color:transparent}`;
    } catch (error) {
      console.warn(`icon ${id}: ${error instanceof Error ? error.message : error}`);
      return '';
    }
  }));
  return rules.join('\n');
}
