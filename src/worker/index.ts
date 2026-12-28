// The site itself: asks for the entry code, serves the stored pages, and keeps reports and visit counts.
import { nearestCity, temperatureAt, type Forecast } from '../site/cities.ts';
import { sign, verify } from './entry.ts';

/** The parts of Workers KV that are used here. */
export interface Store {
  getWithMetadata(key: string, type: 'stream'): Promise<{ value: ReadableStream | null; metadata: unknown }>;
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number; metadata?: unknown }): Promise<void>;
  list(options: { prefix: string; limit: number }): Promise<{ keys: unknown[] }>;
}

export interface Env {
  SITE: Store;
  LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** The code that the invited readers got. A new code asks everyone to enter again. */
  ENTRY_CODE: string;
}

interface Context { waitUntil(promise: Promise<unknown>): void }

const DAY = 86_400;
const ENTRY_DAYS = 30;
/** A reader is counted by the number of different days, out of this many, on which the site was opened. */
const VISIT_DAYS = 28;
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

/** A stored file, or undefined. `edit` changes a page's text before it is sent. */
async function stored(env: Env, path: string, status: number, edit?: (html: string) => string): Promise<Response | undefined> {
  const { value, metadata } = await env.SITE.getWithMetadata(`file:${path}`, 'stream');
  if (!value) return undefined;
  const headers = { 'Content-Type': (metadata as { type: string }).type };
  if (!edit) return new Response(value, { status, headers: { ...headers, 'Cache-Control': 'private, max-age=31536000, immutable' } });
  return new Response(edit(await new Response(value).text()), { status, headers: { ...headers, 'Cache-Control': 'private, no-cache' } });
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

/**
 * Counts how many readers come back, without knowing who they are. The browser keeps the days on which it opened
 * the site. On the first page of each day, only their number is saved.
 */
function visit(request: Request, env: Env, context: Context, now: Date): string | undefined {
  const day = israelDay(now);
  const today = Date.parse(day) / (DAY * 1000);
  const before = cookie(request, 'days').split('.').map(Number).filter(d => d > today - VISIT_DAYS && d <= today);
  if (before.includes(today)) return undefined;
  const days = [...new Set(before), today];
  context.waitUntil(env.SITE.put(`visit:${day}:${crypto.randomUUID()}`, '', { metadata: { days: days.length }, expirationTtl: 400 * DAY })
    .catch(() => console.warn('A visit was not counted')));
  return setCookie('days', days.join('.'), VISIT_DAYS);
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

  const limited = async () => !(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' })).success;
  if (!await verify(env.ENTRY_CODE, cookie(request, 'entry'), now)) {
    if (pathname.startsWith('/p/') || pathname === '/report') return text('Enter the code first', 401);
    const entry = (edit: (html: string) => string) => stored(env, '/login', 401, edit);
    if (read) return await entry(html => html) ?? text('The site is not ready yet', 503);
    if (await limited()) return text('יותר מדי ניסיונות. אפשר לנסות שוב בעוד דקה.', 429);
    const given = (await request.formData().catch(() => undefined))?.get('code');
    // The cookie is signed with the code itself, so only the right code makes one that is accepted.
    const made = typeof given === 'string' ? await sign(given, new Date(now.getTime() + ENTRY_DAYS * DAY * 1000)) : '';
    if (!await verify(env.ENTRY_CODE, made, now)) {
      return await entry(html => html.replace('role="alert" hidden', 'role="alert"')) ?? text('Wrong code', 401);
    }
    // Back to the page that was asked for.
    return new Response(null, { status: 303, headers: { Location: pathname.replace(/^\/{2,}/, '/'), 'Set-Cookie': setCookie('entry', made, ENTRY_DAYS) } });
  }

  if (!read) {
    if (pathname !== '/report') return new Response(null, { status: 303, headers: { Location: pathname.replace(/^\/{2,}/, '/') } });
    return await limited() ? text('Too many reports', 429) : report(request, env, now);
  }
  if (pathname.startsWith('/p/')) return await stored(env, pathname, 200) ?? text('Not found', 404);
  if (pathname === '/login') return new Response(null, { status: 303, headers: { Location: '/' } });
  const here = await whereabouts(request, env, now);
  const fill = (html: string) => html.replace('data-here=""', () => `data-here="${here}"`);
  const page = await stored(env, pathname, 200, fill);
  if (!page) return await stored(env, '/404', 404, fill) ?? text('Not found', 404);
  const days = visit(request, env, context, now);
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
