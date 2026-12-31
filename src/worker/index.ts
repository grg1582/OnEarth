// The site itself: asks for the entry code, serves the stored pages, keeps reports, and counts readers.
import type { Code, Count, Page, Summary } from './counter.ts';
import { LINK_ONLY, SOURCES } from '../sources.ts';
import { sign, verify } from './entry.ts';
import { statsBody, type Claim, type Report, type Reports } from './stats.ts';

export { Counter } from './counter.ts';

/** The parts of Workers KV that are used here. */
export interface Store {
  getWithMetadata(key: string, type: 'stream'): Promise<{ value: ReadableStream | null; metadata: unknown }>;
  put(key: string, value: string): Promise<void>;
  /** In the order of the names, up to 1,000 at a time. `cursor` continues an earlier answer. */
  list(options: { prefix: string; limit?: number; cursor?: string }): Promise<{ keys: { name: string }[]; cursor?: string }>;
}

export interface Env {
  SITE: Store;
  LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** The code that the invited readers got. A new code asks everyone to enter again. */
  ENTRY_CODE: string;
  /** A second entry code, for outlets that want to see the site. It can be changed or removed without asking the readers to enter again. */
  GUEST_CODE?: string;
  /** Opens the page with the counts. */
  STATS_CODE: string;
  COUNTER: { idFromName(name: string): unknown; get(id: unknown): { fetch(url: string, init?: RequestInit): Promise<Response> } };
}

interface Context { waitUntil(promise: Promise<unknown>): void }

const DAY = 86_400;
const ENTRY_DAYS = 30;
const STATS_DAYS = 365;
/** The browser keeps the days on which it opened the site for this long, which is more than any month. */
const VISIT_DAYS = 35;
const REPORTS_PER_DAY = 100;
const CLAIMS_PER_DAY = 20;
/** The parts of a message about rights, and their greatest lengths. All of them are needed. */
const CLAIM_PARTS = { name: 100, owner: 100, email: 200, link: 500, text: 3000 };
/** How many reports `/stats` shows. */
const REPORTS_SHOWN = 50;

const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

const israelDay = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now);
const israelHour = (now: Date) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', hour: 'numeric', hourCycle: 'h23' }).format(now));
const PAGES: Record<string, Page> = { '/': 'home', '/timeline': 'timeline', '/archive': 'archive', '/about': 'about', '/ratings': 'ratings' };
const OUTLETS = new Set([...SOURCES, ...LINK_ONLY].map(s => s.id));
const text = (body: string, status: number) => new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
const setCookie = (name: string, value: string, days: number) =>
  `${name}=${value}; Path=/; Max-Age=${days * DAY}; HttpOnly; Secure; SameSite=Lax`;

function cookie(request: Request, name: string): string {
  const found = (request.headers.get('Cookie') ?? '').split('; ').find(c => c.startsWith(`${name}=`));
  return found?.slice(name.length + 1) ?? '';
}

/** What is stored beside a file. Only an event's page has a title. */
interface Meta { type: string; title?: string }

/** A stored file, or undefined. `edit` changes a page's text before it is sent. */
async function stored(env: Env, path: string, status: number, edit?: (html: string, meta: Meta) => string): Promise<Response | undefined> {
  const { value, metadata } = await env.SITE.getWithMetadata(`file:${path}`, 'stream');
  if (!value) return undefined;
  const meta = metadata as Meta;
  const headers = { 'Content-Type': meta.type };
  if (!edit) return new Response(value, { status, headers: { ...headers, 'Cache-Control': 'private, max-age=31536000, immutable' } });
  return new Response(edit(await new Response(value).text(), meta), { status, headers: { ...headers, 'Cache-Control': 'private, no-cache' } });
}

const counter = (env: Env) => env.COUNTER.get(env.COUNTER.idFromName('site'));

/**
 * Counts readers and opened events, without knowing who the readers are. The browser keeps the days on which it
 * opened the site, and only their number is used, on the first page of each day. Of the browser's own description only
 * "a phone or a computer" is used. Returns the cookie to set then.
 */
function visit(request: Request, env: Env, context: Context, now: Date, page: Page | undefined, event: Count['event'], code: Code): string | undefined {
  const day = israelDay(now);
  const today = Date.parse(day) / (DAY * 1000);
  const before = cookie(request, 'days').split('.').map(Number).filter(d => Number.isInteger(d) && d > today - VISIT_DAYS && d <= today);
  const days = [...new Set([...before, today])];
  const isFirst = !before.includes(today);
  let streak = 1;
  while (before.includes(today - streak)) streak++;
  const thisMonth = (d: number) => new Date(d * DAY * 1000).toISOString().startsWith(day.slice(0, 7));
  const count: Count = { day, code, ...(isFirst && { monthDays: days.filter(thisMonth).length }), ...(event && { event }),
    ...(page && { view: { page, hour: israelHour(now) } }),
    ...(isFirst && { reader: { device: isPhone(request) ? 'phone' : 'computer', isNew: !before.length, streak } }) };
  if (isFirst || page) {
    context.waitUntil(counter(env).fetch('https://counter/', { method: 'POST', body: JSON.stringify(count) })
      .catch(() => console.warn('A visit was not counted')));
  }
  return isFirst ? setCookie('days', days.join('.'), VISIT_DAYS) : undefined;
}

/** Counts a click on a link to an article, by its outlet only. The article and the event are not sent. */
async function wentOut(request: Request, env: Env, context: Context, now: Date): Promise<Response> {
  const outlet = await request.text();
  if (!OUTLETS.has(outlet)) return text('Unknown outlet', 400);
  // Its own key, so that clicks do not use up the tries of the entry code.
  if ((await env.LIMIT.limit({ key: `out:${request.headers.get('CF-Connecting-IP') ?? ''}` })).success) {
    context.waitUntil(counter(env).fetch('https://counter/', { method: 'POST', body: JSON.stringify({ day: israelDay(now), outlet } satisfies Count) })
      .catch(() => console.warn('A click was not counted')));
  }
  return new Response(null, { status: 204 });
}

/** Tablets count as phones, except an iPad, which calls itself a computer. */
const isPhone = (request: Request) => /Mobi|Android|iPhone|iPad/i.test(request.headers.get('User-Agent') ?? '');

/** Whether one of the codes signed this cookie. */
async function opens(codes: string[], given: string, now: Date): Promise<boolean> {
  return (await Promise.all(codes.map(code => verify(code, given, now)))).includes(true);
}

/** Whether a program opened the page and not a reader. A check with an ordinary browser says so with the header `X-Check`. */
const isCheck = (request: Request) =>
  request.headers.has('X-Check') || !/^Mozilla\/(?!.*Headless)/.test(request.headers.get('User-Agent') ?? '');

/** Shows a page that asks for a code, and checks the code that was sent. The right one is remembered in `name`. */
async function askForCode(request: Request, env: Env, now: Date, ask: { page: string; name: string; codes: string[]; days: number }): Promise<Response> {
  const form = (edit: (html: string) => string) => stored(env, ask.page, 401, edit);
  if (request.method !== 'POST') return await form(html => html) ?? text('The site is not ready yet', 503);
  if (await isLimited(request, env)) return text('יותר מדי ניסיונות. אפשר לנסות שוב בעוד דקה.', 429);
  const given = (await request.formData().catch(() => undefined))?.get('code');
  // The cookie is signed with the code itself, so only the right code makes one that is accepted.
  const made = typeof given === 'string' ? await sign(given, new Date(now.getTime() + ask.days * DAY * 1000)) : '';
  if (!await opens(ask.codes, made, now)) {
    return await form(html => html.replace('role="alert" hidden', 'role="alert"')) ?? text('Wrong code', 401);
  }
  const back = redirect(request);
  back.headers.set('Set-Cookie', setCookie(ask.name, made, ask.days));
  return back;
}

/** To the same address, or to `path`. */
function redirect(request: Request, path = new URL(request.url).pathname): Response {
  return new Response(null, { status: 303, headers: { Location: path.replace(/^\/{2,}/, '/') } });
}

async function isLimited(request: Request, env: Env): Promise<boolean> {
  return !(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' })).success;
}

async function report(request: Request, env: Env, now: Date): Promise<Response> {
  const body = await request.json().catch(() => undefined) as { slug?: unknown; text?: unknown } | undefined;
  const words = typeof body?.text === 'string' ? body.text.trim() : '';
  if (typeof body?.slug !== 'string' || !/^[a-z0-9-]{1,80}$/.test(body.slug) || !words || words.length > 1000) return text('Bad report', 400);
  const prefix = `report:${israelDay(now)}:`;
  // A limit, so that reports cannot use up the day's writes, which the site's updates need.
  if ((await env.SITE.list({ prefix, limit: REPORTS_PER_DAY })).keys.length >= REPORTS_PER_DAY) return text('Too many reports', 503);
  await env.SITE.put(prefix + crypto.randomUUID(), JSON.stringify({ at: now.toISOString(), slug: body.slug, text: words }));
  return text('Saved', 201);
}

/** Saves a message about rights. Its writer may not have the entry code. */
async function claim(request: Request, env: Env, now: Date): Promise<Response> {
  const body = await request.json().catch(() => undefined) as Record<string, unknown> | undefined;
  const parts: Record<string, string> = {};
  for (const [part, longest] of Object.entries(CLAIM_PARTS)) {
    const given = body?.[part];
    const words = typeof given === 'string' ? given.trim() : '';
    if (!words || words.length > longest) return text('Bad message', 400);
    parts[part] = words;
  }
  if (!/^[^\s@]+@[^\s@]+$/.test(parts.email!)) return text('Bad message', 400);
  const prefix = `claim:${israelDay(now)}:`;
  if ((await env.SITE.list({ prefix, limit: CLAIMS_PER_DAY })).keys.length >= CLAIMS_PER_DAY) return text('Too many messages', 503);
  await env.SITE.put(prefix + crypto.randomUUID(), JSON.stringify({ at: now.toISOString(), ...parts }));
  return text('Saved', 201);
}

async function names(env: Env, prefix: string): Promise<string[]> {
  const found: string[] = [];
  let cursor: string | undefined;
  do {
    const part = await env.SITE.list({ prefix, ...(cursor && { cursor }) });
    found.push(...part.keys.map(k => k.name));
    cursor = part.cursor;
  } while (cursor);
  return found;
}

async function saved(env: Env, key: string): Promise<string | undefined> {
  const { value } = await env.SITE.getWithMetadata(key, 'stream');
  return value ? new Response(value).text() : undefined;
}

/** The newest messages about rights. `npm run inbox -- done` marks them too. */
async function claims(env: Env): Promise<Claim[]> {
  const [all, checked] = await Promise.all([names(env, 'claim:'), names(env, 'checked:claim:')]);
  const found = await Promise.all(all.slice(-REPORTS_SHOWN).map(async (key): Promise<Claim | undefined> => {
    const [body, done] = await Promise.all([saved(env, key), checked.includes(`checked:${key}`) ? saved(env, `checked:${key}`) : undefined]);
    return body ? { ...JSON.parse(body) as Claim, found: done } : undefined;
  }));
  return found.filter(c => c !== undefined).sort((a, b) => b.at.localeCompare(a.at));
}

/** The newest reports, with what `npm run inbox -- done` wrote about them under `checked:`. */
async function reports(env: Env): Promise<Reports> {
  const [all, checked] = await Promise.all([names(env, 'report:'), names(env, 'checked:report:')]);
  const done = new Set(checked);
  const read = (key: string) => saved(env, key);
  const titles = new Map<string, Promise<string | undefined>>();
  const title = async (slug: string) => {
    const { value, metadata } = await env.SITE.getWithMetadata(`file:/e/${slug}`, 'stream');
    await value?.cancel();
    return (metadata as Meta | null)?.title;
  };
  // The names start with the day, so the newest days are last.
  const newest = await Promise.all(all.slice(-REPORTS_SHOWN).map(async (key): Promise<Report | undefined> => {
    const [body, found] = await Promise.all([read(key), done.has(`checked:${key}`) ? read(`checked:${key}`) : undefined]);
    if (!body) return undefined;
    const { at, slug, text } = JSON.parse(body) as { at: string; slug: string; text: string };
    if (!titles.has(slug)) titles.set(slug, title(slug));
    return { at, slug, text, title: await titles.get(slug), found };
  }));
  return {
    total: all.length,
    waiting: all.filter(key => !done.has(`checked:${key}`)).length,
    newest: newest.filter(r => r !== undefined).sort((a, b) => b.at.localeCompare(a.at)),
  };
}

async function respond(request: Request, env: Env, context: Context): Promise<Response> {
  const now = new Date();
  const { pathname } = new URL(request.url);
  const read = request.method === 'GET' || request.method === 'HEAD';
  if (!read && request.method !== 'POST') return text('Method not allowed', 405);
  if (pathname === '/robots.txt') return text('User-agent: *\nDisallow: /\n', 200);
  // The entry page needs the styles and fonts.
  if (read && pathname.startsWith('/f/')) return await stored(env, pathname, 200) ?? text('Not found', 404);

  const isOwner = await verify(env.STATS_CODE, cookie(request, 'stats'), now);
  if (pathname === '/stats') {
    if (!isOwner) return askForCode(request, env, now, { page: '/stats-login', name: 'stats', codes: [env.STATS_CODE], days: STATS_DAYS });
    if (!read) return redirect(request);
    const day = israelDay(now);
    const [summary, sent, rights] = await Promise.all([
      counter(env).fetch(`https://counter/?day=${day}`).then(res => res.json() as Promise<Summary>),
      reports(env).catch(() => undefined),
      claims(env).catch(() => undefined),
    ]);
    return await stored(env, '/stats', 200, html => html.replace('<!--stats-->', () => statsBody(summary, day, sent, rights))) ?? text('Not found', 404);
  }

  if (pathname === '/copyright') {
    if (read) return await stored(env, pathname, 200, html => html) ?? text('Not found', 404);
    return await isLimited(request, env) ? text('Too many messages', 429) : claim(request, env, now);
  }
  const codes = env.GUEST_CODE ? [env.ENTRY_CODE, env.GUEST_CODE] : [env.ENTRY_CODE];
  const entry = cookie(request, 'entry');
  const isInvited = await verify(env.ENTRY_CODE, entry, now);
  if (!isInvited && !await opens(codes, entry, now)) {
    if (pathname.startsWith('/p/') || pathname === '/report' || pathname === '/out') return text('Enter the code first', 401);
    return askForCode(request, env, now, { page: '/login', name: 'entry', codes, days: ENTRY_DAYS });
  }
  if (!read) {
    if (pathname === '/out') return isOwner || isCheck(request) ? new Response(null, { status: 204 }) : wentOut(request, env, context, now);
    if (pathname !== '/report') return redirect(request);
    return await isLimited(request, env) ? text('Too many reports', 429) : report(request, env, now);
  }
  if (pathname.startsWith('/p/')) return await stored(env, pathname, 200) ?? text('Not found', 404);
  if (pathname === '/login' || pathname === '/stats-login') return redirect(request, '/');
  let event: Count['event'];
  const noteEvent = (html: string, { title }: Meta) => {
    if (title) event = { slug: pathname.slice('/e/'.length), title };
    return html;
  };
  const page = await stored(env, pathname, 200, noteEvent);
  if (!page) return await stored(env, '/404', 404, noteEvent) ?? text('Not found', 404);
  // The owner's own visits, and checks of the site, would hide the readers'.
  const days = isOwner || isCheck(request) ? undefined : visit(request, env, context, now, event ? 'event' : PAGES[pathname], event, isInvited ? 'readers' : 'outlets');
  if (days) page.headers.append('Set-Cookie', days);
  return page;
}

export default {
  async fetch(request: Request, env: Env, context: Context): Promise<Response> {
    const response = await respond(request, env, context);
    for (const [name, value] of Object.entries(HEADERS)) response.headers.set(name, value);
    return request.method === 'HEAD' ? new Response(null, response) : response;
  },
};
