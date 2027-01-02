import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { fontFaces, script, stylesheet } from './assets.ts';
import type { EventView, Past } from './model.ts';
import { cutPictures } from './pictures.ts';
import { aboutPage, archivePage, copyrightPage, esc, eventPage, footer, header, home, listed, loginPage, missingPage, ratingsPage, SLOGAN, statsLoginPage, statsPage, timeline, type Href } from './render.ts';

/** One stored file, as the Worker serves it. */
export interface SiteFile {
  /** The address on the site. */
  path: string;
  type: string;
  body: string | Buffer;
  /** An event's title, for counting how often its page is opened. */
  title?: string;
  /** Days until it is deleted, counted from the last time it was published. */
  days?: number;
}

/** An event leaves the home page within a day or two, but its page is kept, and the archive leads to it. */
const EVENT_DAYS = 30;

export const siteHref: Href = page => {
  if (page === 'home') return '/';
  return ['about', 'archive', 'copyright', 'ratings', 'timeline'].includes(page) ? `/${page}` : `/e/${page}`;
};

interface Options {
  email: string;
  iconCss: string;
  /** What the last call returned. */
  archive?: Past[];
  now?: Date;
}

/**
 * The pages, and the files they use. A file's name changes with its content, so browsers can keep it. `archive` has every
 * event whose page is still stored, with those of the home page. It is a day short, so that no link leads to a deleted page.
 * An event that a later one overtook gets a page, and is in the archive at once.
 */
export async function buildSite(events: EventView[], options: Options): Promise<{ files: SiteFile[]; pages: SiteFile[]; archive: Past[] }> {
  const files = new Map<string, SiteFile>();
  const add = (dir: 'f' | 'p', name: string, type: string, body: string | Buffer): string => {
    const path = `/${dir}/${createHash('sha256').update(body).digest('hex').slice(0, 12)}-${name}`;
    files.set(path, { path, type, body });
    return path;
  };

  const css = [await fontFaces((name, body) => add('f', name, 'font/woff2', body)), await stylesheet(), options.iconCss].join('\n');
  const style = add('f', 'style.css', 'text/css; charset=utf-8', css);
  const code = add('f', 'site.js', 'text/javascript; charset=utf-8', await script(['tabs.js', 'articles.js', 'coverage.js', 'line.js', 'report.js', 'claim.js', 'jump.js', 'topics.js', 'out.js']));
  const theme = add('f', 'theme.js', 'text/javascript; charset=utf-8', await readFile(new URL('theme.js', import.meta.url)));
  // The tab's icon has round corners. An iPhone rounds the corners of its own icon, and takes only a PNG.
  const drawing = await readFile(new URL('icon.svg', import.meta.url), 'utf8');
  const icon = add('f', 'icon.svg', 'image/svg+xml', drawing.replace('<svg ', '<svg style="border-radius:20%" '));
  const appIcon = add('f', 'app-icon.png', 'image/png', await sharp(Buffer.from(drawing), { density: 144 }).resize(180, 180).png().toBuffer());

  const shown = await cutPictures(events, (name, webp) => add('p', name, 'image/webp', webp));

  const now = options.now ?? new Date();
  const oldest = new Date(now.getTime() - (EVENT_DAYS - 1) * 86_400_000).toISOString();
  const current = shown.filter(e => !e.later);
  const stored = (e: EventView): Past => ({ ...listed(e), storedAt: now.toISOString() });
  const past = [
    ...shown.filter(e => e.later).map(stored),
    ...(options.archive ?? []).filter(p => p.storedAt > oldest && !events.some(e => e.slug === p.slug)),
  ];

  const page = (path: string, title: string, body: string, days?: number): SiteFile => ({
    path, days, type: 'text/html; charset=utf-8', body: `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${SLOGAN}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${SLOGAN}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#f3f3f3">
<link rel="icon" href="${icon}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${appIcon}">
<meta name="apple-mobile-web-app-title" content="תמונה מלאה">
<link rel="stylesheet" href="${style}">
<script src="${theme}"></script>
<script type="module" src="${code}"></script>
</head><body>
${body}
</body></html>
` });
  const full = (path: string, title: string, body: string, days?: number) =>
    page(path, title, `${header(siteHref)}\n${body}\n${footer(siteHref)}`, days);
  const name = 'תמונה מלאה';
  return {
    files: [...files.values()],
    pages: [
      ...shown.map(e => ({ ...full(siteHref(e.slug), `${e.title} | ${name}`, eventPage(e, siteHref), EVENT_DAYS), title: e.title })),
      full('/about', `אודות ויצירת קשר | ${name}`, aboutPage(siteHref, options.email)),
      full('/ratings', `המקורות שלנו | ${name}`, ratingsPage(siteHref)),
      full('/copyright', `זכויות יוצרים | ${name}`, copyrightPage(siteHref, options.email)),
      full('/404', `העמוד לא נמצא | ${name}`, missingPage(siteHref)),
      page('/login', name, loginPage(siteHref)),
      page('/stats-login', `נתוני שימוש | ${name}`, statsLoginPage()),
      full('/stats', `נתוני שימוש | ${name}`, statsPage()),
      full('/timeline', `ציר זמן | ${name}`, timeline(current, siteHref, past.length > 0)),
      ...past.length ? [full('/archive', `ארכיון | ${name}`, archivePage(past, siteHref))] : [],
      // Last, so that it never links to a page that is not stored yet.
      full('/', `${name} | ${SLOGAN}`, home(current, siteHref, past.length > 0)),
    ],
    archive: [...current.map(stored), ...past],
  };
}
