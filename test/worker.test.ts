import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { buildSite } from '../src/site/build.ts';
import type { EventView } from '../src/site/model.ts';
import { Counter } from '../src/worker/counter.ts';
import worker, { type Env } from '../src/worker/index.ts';
import { statsBody } from '../src/worker/stats.ts';

const events: EventView[] = [{
  slug: 'budget', title: 'אושר התקציב', topic: 'כלכלה', updatedAt: '2026-12-28T10:00:00.000Z',
  picture: { src: `data:image/jpeg;base64,${Buffer.from('picture').toString('base64')}`, alt: 'הכנסת', author: 'a', license: 'CC0', licenseUrl: 'https://example.com/l', page: 'https://example.com/p' },
  sides: { center: { points: ['נקודה'], cards: [{ sourceId: 'ynet', url: 'https://example.com/a', title: 'כותרת', translated: false, publishedAt: '2026-12-28T10:00:00.000Z' }] } },
}];
const site = await buildSite(events, { email: 'editor@example.com', iconCss: '' });

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());

interface Saved { value: string | Buffer; metadata?: unknown }

function setUp() {
  const saved = new Map<string, Saved>();
  for (const f of [...site.files, ...site.pages]) saved.set(`file:${f.path}`, { value: f.body, metadata: { type: f.type, title: f.title } });
  const hour = new Date().toISOString().slice(0, 13);
  saved.set('weather', { value: JSON.stringify({ haifa: { [hour]: 17 } }) });
  let tries = 0;
  const db = new DatabaseSync(':memory:');
  const counter = new Counter({ storage: { sql: { exec: (query, ...values) => {
    const rows = db.prepare(query).all(...values);
    return { toArray: () => rows as Record<string, string | number | null>[] };
  } } } });
  const env: Env = {
    ENTRY_CODE: 'Example Code 1',
    STATS_CODE: 'counts 2',
    COUNTER: { idFromName: name => name, get: () => ({ fetch: (url, init) => counter.fetch(new Request(url, init)) }) },
    LIMIT: { limit: async () => ({ success: ++tries <= 20 }) },
    SITE: {
      getWithMetadata: async key => {
        const found = saved.get(key);
        return { value: found ? new Response(new Uint8Array(Buffer.from(found.value))).body : null, metadata: found?.metadata ?? null };
      },
      get: async key => JSON.parse(String(saved.get(key)?.value ?? 'null')),
      put: async (key, value) => { saved.set(key, { value }); },
      list: async ({ prefix, limit }) => ({ keys: [...saved.keys()].filter(k => k.startsWith(prefix)).slice(0, limit) }),
    },
  };
  const waiting: Promise<unknown>[] = [];
  const ask = async (path: string, init: RequestInit = {}, cf?: object) => {
    const request = Object.assign(new Request(`https://site.example${path}`, init), { cf });
    const response = await worker.fetch(request, env, { waitUntil: p => { waiting.push(p); } });
    await Promise.all(waiting);
    return response;
  };
  const enter = (code: string, path = '/') => ask(path, { method: 'POST', body: new URLSearchParams({ code }) });
  const entered = async () => ({ Cookie: (await enter('Example Code 1')).headers.getSetCookie()[0]!.split(';')[0]! });
  const summary = async (day = today()) => (await counter.fetch(new Request(`https://counter/?day=${day}`))).json();
  return { env, saved, ask, enter, entered, summary };
}

test('without the code every address shows only the entry page', async () => {
  const { ask } = setUp();
  for (const path of ['/', '/e/budget', '/about', '/nothing', '/login']) {
    const res = await ask(path);
    const html = await res.text();
    assert.equal(res.status, 401, path);
    assert.ok(html.includes('קוד הכניסה') && !html.includes('אושר התקציב') && !html.includes('editor@'), path);
  }
  const picture = site.files.find(f => f.path.startsWith('/p/'))!;
  assert.equal((await ask(picture.path)).status, 401);
  assert.equal((await ask('/report', { method: 'POST', body: '{"slug":"budget","text":"x"}' })).status, 401);
});

test('the entry page can load its styles, and search engines are kept out', async () => {
  const { ask } = setUp();
  const style = /href="(\/f\/[^"]+style\.css)"/.exec(await (await ask('/')).text())![1]!;
  const res = await ask(style);
  assert.equal(res.headers.get('Content-Type'), 'text/css; charset=utf-8');
  assert.match(await (await ask('/robots.txt')).text(), /Disallow: \//);
  assert.match(res.headers.get('X-Robots-Tag')!, /noindex/);
});

test('the right code opens the page that was asked for, and is remembered for a month', async () => {
  const { ask, enter } = setUp();
  const res = await enter('\u200f example  code-1 ', '/e/budget');
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('Location'), '/e/budget');
  const cookie = res.headers.getSetCookie()[0]!;
  assert.match(cookie, /Max-Age=2592000; HttpOnly; Secure; SameSite=Lax/);
  const page = await ask('/e/budget', { headers: { Cookie: cookie.split(';')[0]! } });
  assert.equal(page.status, 200);
  assert.ok((await page.text()).includes('אושר התקציב'));
});

test('a wrong code, an empty code, a changed cookie and an old cookie do not open the site', async () => {
  const { ask, enter, entered, env } = setUp();
  for (const code of ['example code 2', '', ' ']) {
    const res = await enter(code);
    assert.equal(res.status, 401);
    assert.ok((await res.text()).includes('role="alert">'));
    assert.equal(res.headers.getSetCookie().length, 0);
  }
  const { Cookie } = await entered();
  const later = Cookie.replace(/=\d+/, m => `=${Number(m.slice(1)) + 1}`);
  for (const bad of [later, 'entry=1.' + '0'.repeat(64), 'entry=x']) assert.equal((await ask('/', { headers: { Cookie: bad } })).status, 401);
  assert.equal((await ask('/', { headers: { Cookie } })).status, 200);
  env.ENTRY_CODE = 'a new code';
  assert.equal((await ask('/', { headers: { Cookie } })).status, 401);
});

test('guessing is stopped after 20 tries', async () => {
  const { enter } = setUp();
  for (let i = 0; i < 20; i++) assert.equal((await enter(`guess ${i}`)).status, 401);
  assert.equal((await enter('Example Code 1')).status, 429);
});

test('entering never leads to another site', async () => {
  const { enter } = setUp();
  assert.equal((await enter('Example Code 1', '//evil.example/x')).headers.get('Location'), '/evil.example/x');
});

test('every link and file on the pages is stored', async () => {
  const { ask, entered } = setUp();
  const headers = await entered();
  for (const page of site.pages) {
    for (const [, path] of String(page.body).matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      assert.equal((await ask(path!, { headers })).status, 200, `${page.path} asks for ${path}`);
    }
  }
  const missing = await ask('/e/nothing', { headers });
  assert.equal(missing.status, 404);
  assert.ok((await missing.text()).includes('העמוד לא נמצא'));
});

test('the page gets the nearest city and its temperature, and nothing for a reader abroad', async () => {
  const { ask, entered } = setUp();
  const headers = await entered();
  const here = async (cf?: object) => /data-here="([^"]*)"/.exec(await (await ask('/', { headers }, cf)).text())![1];
  assert.match((await here({ latitude: '32.8', longitude: '35.0' }))!, /חיפה.*&quot;temperature&quot;:17/);
  assert.equal(await here({ latitude: '51.5', longitude: '-0.1' }), '');
  assert.equal(await here(), '');
});

test('a browser is counted once a day, and events each time they are opened', async () => {
  const { ask, entered, summary } = setUp();
  const { Cookie } = await entered();
  const now = Date.parse(today()) / 864e5;
  const res = await ask('/e/budget', { headers: { Cookie: `${Cookie}; days=${now - 90}.x` } });
  const days = res.headers.getSetCookie()[0]!.split(';')[0]!;
  assert.equal(days, `days=${now}`);
  for (const path of ['/e/budget', '/', '/e/nothing']) {
    assert.equal((await ask(path, { headers: { Cookie: `${Cookie}; ${days}` } })).headers.getSetCookie().length, 0);
  }
  assert.deepEqual(await summary(), {
    days: [{ day: today(), readers: 1 }],
    months: [{ month: today().slice(0, 7), readers: 1, regular: 0 }],
    events: [{ slug: 'budget', title: 'אושר התקציב', opens: 2 }],
  });
});

test('a reader is new once a month and regular from the eighth day of it', async () => {
  const { env, summary } = setUp();
  const counter = env.COUNTER.get('site');
  const add = (body: object) => counter.fetch('https://counter/', { method: 'POST', body: JSON.stringify(body) });
  for (let i = 1; i <= 10; i++) await add({ day: `2027-01-${String(i).padStart(2, '0')}`, monthDays: i });
  await add({ day: '2027-01-10', monthDays: 1 });
  await add({ day: '2027-02-01', monthDays: 1 });
  const { months, days } = await summary('2027-02-05') as { months: unknown[]; days: { day: string }[] };
  assert.deepEqual(months, [{ month: '2027-02', readers: 1, regular: 0 }, { month: '2027-01', readers: 2, regular: 1 }]);
  assert.equal(days[0]!.day, '2027-01-07');
});

test('the counts open only with their own code, and the owner is not counted', async () => {
  const { ask, enter, entered, summary } = setUp();
  const reader = await entered();
  for (const headers of [{}, reader]) {
    const res = await ask('/stats', { headers });
    assert.equal(res.status, 401);
    assert.ok((await res.text()).includes('קוד הנתונים'));
  }
  assert.equal((await enter('Example Code 1', '/stats')).status, 401);
  const res = await enter('counts 2', '/stats');
  assert.equal(res.headers.get('Location'), '/stats');
  const owner = res.headers.getSetCookie()[0]!.split(';')[0]!;
  assert.equal((await ask('/', { headers: { Cookie: owner } })).status, 401);
  const both = { Cookie: `${reader.Cookie}; ${owner}` };
  assert.equal((await ask('/e/budget', { headers: both })).headers.getSetCookie().length, 0);
  assert.deepEqual(await summary(), { days: [], months: [], events: [] });
  const page = await (await ask('/stats', { headers: both })).text();
  assert.ok(page.includes('קוראים היום') && !page.includes('<!--stats-->'));
});

test('the counts page shows every day of the last month, and event titles as text', () => {
  const html = statsBody({
    days: [{ day: '2027-01-09', readers: 4 }, { day: '2027-01-10', readers: 2 }],
    months: [{ month: '2027-01', readers: 5, regular: 1 }],
    events: [{ slug: 'a', title: '<b>x', opens: 1 }],
  }, '2027-01-10');
  assert.equal(html.match(/<li tabindex/g)?.length, 30);
  assert.match(html, /height:100%.*height:50%/s);
  assert.ok(html.includes('פתיחה אחת') && !html.includes('<b>x'));
});

test('a report is saved with its text and page, and a bad or a hundred-and-first one is not', async () => {
  const { ask, entered, saved, env } = setUp();
  env.LIMIT = { limit: async () => ({ success: true }) };
  const headers = await entered();
  const send = (body: unknown) => ask('/report', { method: 'POST', headers, body: JSON.stringify(body) });
  assert.equal((await send({ slug: 'budget', text: ' טעות ' })).status, 201);
  const reports = () => [...saved].filter(([k]) => k.startsWith('report:'));
  const { at, ...rest } = JSON.parse(String(reports()[0]![1].value));
  assert.deepEqual(rest, { slug: 'budget', text: 'טעות' });
  assert.ok(Date.parse(at));
  for (const bad of [{}, null, { slug: 'budget', text: ' ' }, { slug: '../x', text: 'x' }, { slug: 'budget', text: 'x'.repeat(1001) }]) {
    assert.equal((await send(bad)).status, 400);
  }
  for (let i = 1; i < 100; i++) await send({ slug: 'budget', text: 'x' });
  assert.equal((await send({ slug: 'budget', text: 'x' })).status, 503);
  assert.equal(reports().length, 100);
});
