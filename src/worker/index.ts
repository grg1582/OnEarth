// The site itself: asks for the entry code, serves the stored pages, keeps reports, and counts readers.
import { nearestCity, temperatureAt, type Forecast } from '../site/cities.ts';
import type { Count, Summary } from './counter.ts';
import { sign, verify } from './entry.ts';
import { statsBody } from './stats.ts';

export { Counter } from './counter.ts';

/** The parts of Workers KV that are used here. */
export interface Store {
  getWithMetadata(key: string, type: 'stream'): Promise<{ value: ReadableStream | null; metadata: unknown }>;
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  list(options: { prefix: string; limit: number }): Promise<{ keys: unknown[] }>;
}

export interface Env {
  SITE: Store;
  LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** The code that the invited readers got. A new code asks everyone to enter again. */
  ENTRY_CODE: string;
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

const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};

const israelDay = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now);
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

let weather: { at: number; forecasts: Record<string, Forecast> } | undefined;

/** The reader's city and temperature, as the value of the page's `data-here`. It is not saved. */
async function whereabouts(request: Request, env: Env, now: Date): Promise<string> {
  const cf = (request as { cf?: { latitude?: string; longitude?: string } }).cf;
  const city = cf?.latitude && cf.longitude ? nearestCity(Number(cf.latitude), Number(cf.longitude)) : undefined;
  if (!city) return '';
  if (!weather || now.getTime() - weather.at > 600_000) {
    weather = { at: now.getTime(), forecasts: (await env.SITE.get('weather', 'json') ?? {}) as Record<string, Forecast> };
  }
  const here = { city: city.name, lat: city.lat, lon: city.lon, temperature: temperatureAt(weather.forecasts[city.id], now) };
  return JSON.stringify(here).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

const counter = (env: Env) => env.COUNTER.get(env.COUNTER.idFromName('site'));

/**
 * Counts readers and opened events, without knowing who the readers are. The browser keeps the days on which it
 * opened the site, and only their number is used, on the first page of each day. Returns the cookie to set then.
 */
function visit(request: Request, env: Env, context: Context, now: Date, event: Count['event']): string | undefined {
  const day = israelDay(now);
  const today = Date.parse(day) / (DAY * 1000);
  const before = cookie(request, 'days').split('.').map(Number).filter(d => Number.isInteger(d) && d > today - VISIT_DAYS && d <= today);
  const days = [...new Set([...before, today])];
  const isFirst = !before.includes(today);
  const thisMonth = (d: number) => new Date(d * DAY * 1000).toISOString().startsWith(day.slice(0, 7));
  const count: Count = { day, ...(isFirst && { monthDays: days.filter(thisMonth).length }), ...(event && { event }) };
  if (isFirst || event) {
    context.waitUntil(counter(env).fetch('https://counter/', { method: 'POST', body: JSON.stringify(count) })
      .catch(() => console.warn('A visit was not counted')));
  }
  return isFirst ? setCookie('days', days.join('.'), VISIT_DAYS) : undefined;
}

/** Shows a page that asks for a code, and checks the code that was sent. The right one is remembered in `name`. */
async function askForCode(request: Request, env: Env, now: Date, ask: { page: string; name: string; code: string; days: number }): Promise<Response> {
  const form = (edit: (html: string) => string) => stored(env, ask.page, 401, edit);
  if (request.method !== 'POST') return await form(html => html) ?? text('The site is not ready yet', 503);
  if (await isLimited(request, env)) return text('יותר מדי ניסיונות. אפשר לנסות שוב בעוד דקה.', 429);
  const given = (await request.formData().catch(() => undefined))?.get('code');
  // The cookie is signed with the code itself, so only the right code makes one that is accepted.
  const made = typeof given === 'string' ? await sign(given, new Date(now.getTime() + ask.days * DAY * 1000)) : '';
  if (!await verify(ask.code, made, now)) {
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
    if (!isOwner) return askForCode(request, env, now, { page: '/stats-login', name: 'stats', code: env.STATS_CODE, days: STATS_DAYS });
    if (!read) return redirect(request);
    const day = israelDay(now);
    const summary = await (await counter(env).fetch(`https://counter/?day=${day}`)).json() as Summary;
    return await stored(env, '/stats', 200, html => html.replace('<!--stats-->', () => statsBody(summary, day))) ?? text('Not found', 404);
  }

  if (!await verify(env.ENTRY_CODE, cookie(request, 'entry'), now)) {
    if (pathname.startsWith('/p/') || pathname === '/report') return text('Enter the code first', 401);
    return askForCode(request, env, now, { page: '/login', name: 'entry', code: env.ENTRY_CODE, days: ENTRY_DAYS });
  }
  if (!read) {
    if (pathname !== '/report') return redirect(request);
    return await isLimited(request, env) ? text('Too many reports', 429) : report(request, env, now);
  }
  if (pathname.startsWith('/p/')) return await stored(env, pathname, 200) ?? text('Not found', 404);
  if (pathname === '/login' || pathname === '/stats-login') return redirect(request, '/');
  const here = await whereabouts(request, env, now);
  let event: Count['event'];
  const fill = (html: string, { title }: Meta) => {
    if (title) event = { slug: pathname.slice('/e/'.length), title };
    return html.replace('data-here=""', () => `data-here="${here}"`);
  };
  const page = await stored(env, pathname, 200, fill);
  if (!page) return await stored(env, '/404', 404, fill) ?? text('Not found', 404);
  // The owner's own visits would hide the readers'.
  const days = isOwner ? undefined : visit(request, env, context, now, event);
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
