import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fontFaces, script, stylesheet } from './assets.ts';
import type { EventView } from './model.ts';
import { aboutPage, esc, eventPage, footer, header, home, loginPage, MARK_ICON, missingPage, ratingsPage, SLOGAN, statsLoginPage, statsPage, timeline, type Href } from './render.ts';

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

/** An event leaves the home page within a day or two, but a link that a reader sent keeps working. */
const EVENT_DAYS = 30;

export const siteHref: Href = page => {
  if (page === 'home') return '/';
  return ['about', 'ratings', 'timeline'].includes(page) ? `/${page}` : `/e/${page}`;
};

/** The pages, and the files they use. A file's name changes with its content, so browsers can keep it. */
export async function buildSite(events: EventView[], options: { email: string; iconCss: string }): Promise<{ files: SiteFile[]; pages: SiteFile[] }> {
  const files = new Map<string, SiteFile>();
  const add = (dir: 'f' | 'p', name: string, type: string, body: string | Buffer): string => {
    const path = `/${dir}/${createHash('sha256').update(body).digest('hex').slice(0, 12)}-${name}`;
    files.set(path, { path, type, body });
    return path;
  };

  const css = [await fontFaces((name, body) => add('f', name, 'font/woff2', body)), await stylesheet(), options.iconCss].join('\n');
  const style = add('f', 'style.css', 'text/css; charset=utf-8', css);
  const code = add('f', 'site.js', 'text/javascript; charset=utf-8', await script(['tabs.js', 'articles.js', 'coverage.js', 'line.js', 'report.js', 'back.js']));
  const theme = add('f', 'theme.js', 'text/javascript; charset=utf-8', await readFile(new URL('theme.js', import.meta.url)));
  const icon = add('f', 'icon.svg', 'image/svg+xml', MARK_ICON);

  const shown = events.map((e): EventView => {
    if (!e.picture) return e;
    const [, type, data] = /^data:(image\/[a-z]+);base64,(.+)$/.exec(e.picture.src) ?? [];
    if (!type || !data) throw new Error(`${e.slug}: the picture is not a data URL`);
    return { ...e, picture: { ...e.picture, src: add('p', `${e.slug}.${type.slice(6)}`, type, Buffer.from(data, 'base64')) } };
  });

  // The Worker fills `data-here` with the reader's city and temperature.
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
<link rel="stylesheet" href="${style}">
<script src="${theme}"></script>
<script type="module" src="${code}"></script>
</head><body data-here="">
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
      full('/ratings', `איך האתרים מסווגים | ${name}`, ratingsPage(siteHref)),
      full('/404', `העמוד לא נמצא | ${name}`, missingPage(siteHref)),
      page('/login', name, loginPage()),
      page('/stats-login', `נתוני שימוש | ${name}`, statsLoginPage()),
      full('/stats', `נתוני שימוש | ${name}`, statsPage()),
      full('/timeline', `ציר זמן | ${name}`, timeline(shown, siteHref)),
      // Last, so that it never links to a page that is not stored yet.
      full('/', `${name} | ${SLOGAN}`, home(shown, siteHref)),
    ],
  };
}
