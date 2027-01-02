import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import sharp from 'sharp';
import { buildSite } from '../src/site/build.ts';
import type { EventView } from '../src/site/model.ts';
import { Counter } from '../src/worker/counter.ts';
import worker, { type Env } from '../src/worker/index.ts';
import { statsBody } from '../src/worker/stats.ts';

const picture = await sharp({ create: { width: 60, height: 40, channels: 3, background: '#888' } }).jpeg().toBuffer();
const events: EventView[] = [{
  slug: 'budget', title: 'אושר התקציב', topic: 'כלכלה', updatedAt: '2026-12-28T10:00:00.000Z',
  picture: { src: `data:image/jpeg;base64,${picture.toString('base64')}`, alt: 'הכנסת', author: 'a', license: 'CC0', licenseUrl: 'https://example.com/l', page: 'https://example.com/p' },
  sides: { center: { points: ['נקודה'], cards: [{ sourceId: 'ynet', url: 'https://example.com/a', title: 'כותרת', translated: false, publishedAt: '2026-12-28T10:00:00.000Z' }] } },
}];
const site = await buildSite(events, { email: 'editor@example.com', iconCss: '' });

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());

interface Saved { value: string | Buffer; metadata?: unknown }

function setUp() {
  const saved = new Map<string, Saved>();
  for (const f of [...site.files, ...site.pages]) saved.set(`file:${f.path}`, { value: f.body, metadata: { type: f.type, title: f.title } });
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
      put: async (key, value) => { saved.set(key, { value }); },
      list: async ({ prefix, limit }) => ({ keys: [...saved.keys()].filter(k => k.startsWith(prefix)).sort().slice(0, limit).map(name => ({ name })) }),
    },
  };
  const waiting: Promise<unknown>[] = [];
  const ask = async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (!headers.has('User-Agent')) headers.set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0) Chrome/143.0');
    const response = await worker.fetch(new Request(`https://site.example${path}`, { ...init, headers }), env, { waitUntil: p => { waiting.push(p); } });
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

test('the guest code opens the site, but not the counts, and removing it leaves the readers in', async () => {
  const { ask, enter, entered, env, summary } = setUp();
  const { Cookie: reader } = await entered();
  assert.equal((await enter('guest code 7')).status, 401);
  env.GUEST_CODE = 'Guest Code 7';
  const guest = (await enter('guest code 7')).headers.getSetCookie()[0]!.split(';')[0]!;
  const status = async (Cookie: string, path = '/') => (await ask(path, { headers: { Cookie } })).status;
  assert.deepEqual([await status(guest), await status(guest, '/stats'), await status(reader)], [200, 401, 200]);
  const { parts } = await summary() as { parts: { kind: string; name: string; n: number }[] };
  assert.deepEqual(parts.filter(p => p.kind === 'code').map(p => [p.name, p.n]), [['outlets', 1], ['readers', 1]]);
  delete env.GUEST_CODE;
  assert.deepEqual([await status(guest), await status(reader)], [401, 200]);
  env.GUEST_CODE = '';
  assert.equal((await enter('')).status, 401);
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
  const { parts, ...rest } = await summary() as { parts: { kind: string; name: string; n: number }[] };
  assert.deepEqual(rest, {
    days: [{ day: today(), readers: 1, opens: 2 }],
    since: today(),
    partsSince: today(),
    codesSince: today(),
    outs: [],
    outsSince: null,
    streaks: [],
    months: [{ month: today().slice(0, 7), readers: 1, regular: 0 }],
    events: [{ slug: 'budget', title: 'אושר התקציב', opens: 2, today: 2 }],
  });
  const of = (kind: string) => Object.fromEntries(parts.filter(p => p.kind === kind).map(p => [p.name, p.n]));
  assert.deepEqual(of('page'), { event: 2, home: 1 });
  assert.equal(Object.values(of('hour')).reduce((a, b) => a + b), 3);
  assert.deepEqual(of('device'), { computer: 1 });
  assert.deepEqual(of('reader'), { new: 1 });
  assert.deepEqual([of('code'), of('code-views')], [{ readers: 1 }, { readers: 3 }]);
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

test('a reader who also came yesterday is counted, with the days in a row', async () => {
  const { ask, entered, summary } = setUp();
  const { Cookie } = await entered();
  const now = Date.parse(today()) / 864e5;
  const before = (...ago: number[]) => ask('/', { headers: { Cookie: `${Cookie}; days=${ago.map(n => now - n).join('.')}` } });
  await before(2);
  await before(1);
  await before(1, 2, 4);
  await before(...Array.from({ length: 12 }, (_, i) => i + 1));
  const { streaks } = await summary() as { streaks: unknown };
  assert.deepEqual(streaks, [2, 3, 7].map(length => ({ day: today(), length, readers: 1 })));
});

test('a click on an article is counted by its outlet, and not for the owner, a check or an unknown outlet', async () => {
  const { ask, enter, entered, summary } = setUp();
  const { Cookie } = await entered();
  const click = async (body: string, headers: Record<string, string> = {}) => (await ask('/out', { method: 'POST', body, headers: { Cookie, ...headers } })).status;
  assert.equal((await ask('/out', { method: 'POST', body: 'ynet' })).status, 401);
  assert.deepEqual([await click('ynet'), await click('ynet'), await click('now14')], [204, 204, 204]);
  assert.equal(await click('<b>'), 400);
  const owner = (await enter('counts 2', '/stats')).headers.getSetCookie()[0]!.split(';')[0]!;
  assert.deepEqual([await click('ynet', { Cookie: `${Cookie}; ${owner}` }), await click('ynet', { 'X-Check': '1' })], [204, 204]);
  const { parts, outs, outsSince } = await summary() as { parts: unknown; outs: unknown; outsSince: string };
  assert.deepEqual(parts, [{ kind: 'out', name: 'now14', n: 1 }, { kind: 'out', name: 'ynet', n: 2 }]);
  assert.deepEqual([outs, outsSince], [[{ day: today(), n: 3 }], today()]);
  const html = await (await ask('/stats', { headers: { Cookie: owner } })).text();
  assert.match(html, /<li>ynet\n.*2 כניסות \(67%\).*<li>ערוץ 14\n.*כניסה אחת \(33%\)/s);
  const event = await (await ask('/e/budget', { headers: { Cookie } })).text();
  assert.ok(event.includes('data-out="ynet"'));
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
  assert.deepEqual(await summary(), { days: [], since: null, months: [], events: [], streaks: [], parts: [], partsSince: null, codesSince: null, outs: [], outsSince: null });
  const page = await (await ask('/stats', { headers: both })).text();
  assert.ok(page.includes('קוראים היום') && !page.includes('<!--stats-->'));
});

test('checks of the site are not counted', async () => {
  const { ask, entered, summary } = setUp();
  const { Cookie } = await entered();
  const checks: Record<string, string>[] = [{ 'User-Agent': 'curl/8.5.0' }, { 'User-Agent': '' }, { 'User-Agent': 'Mozilla/5.0 (X11) HeadlessChrome/143.0' }, { 'X-Check': '1' }];
  for (const check of checks) {
    const res = await ask('/e/budget', { headers: { Cookie, ...check } });
    assert.deepEqual([res.status, res.headers.getSetCookie().length], [200, 0]);
  }
  assert.equal((await summary()).days.length, 0);
  await ask('/e/budget', { headers: { Cookie } });
  assert.deepEqual((await summary()).days.map((d: { readers: number; opens: number }) => [d.readers, d.opens]), [[1, 1]]);
});

test('the counts page shows every day of the last month, and event titles as text', () => {
  const html = statsBody({
    days: [{ day: '2027-01-09', readers: 4, opens: 6 }, { day: '2027-01-10', readers: 2, opens: 3 }],
    since: '2027-01-08',
    months: [{ month: '2027-01', readers: 5, regular: 1 }],
    events: [{ slug: 'a', title: '<b>x', opens: 1, today: 0 }],
    parts: [{ kind: 'hour', name: '8', n: 3 }, { kind: 'device', name: 'phone', n: 3 }, { kind: 'device', name: 'computer', n: 1 },
      { kind: 'code', name: 'readers', n: 4 }, { kind: 'code', name: 'outlets', n: 1 }, { kind: 'code-views', name: 'readers', n: 9 }],
    codesSince: '2027-01-10',
    outs: [{ day: '2027-01-10', n: 3 }],
    outsSince: '2027-01-10',
    partsSince: '2027-01-10',
    streaks: [{ day: '2027-01-10', length: 2, readers: 1 }],
  }, '2027-01-10');
  assert.equal(html.match(/<li tabindex/g)?.length, 30 + 30 + 30 + 30 + 24);
  assert.ok(html.includes('1 מתוך 4 (25%)'));
  assert.match(html, /height:100%.*height:50%/s);
  assert.ok(html.includes('4 קוראים (80%)') && html.includes('קורא אחד (20%)') && html.includes('9 פתיחות (100%)') && html.includes('אין פתיחות'));
  assert.ok(html.includes('3 (75%)') && html.includes('1 (25%)'));
  // The average is of the 8th, without readers, and the 9th, with four.
  assert.match(html, /בממוצע<\/dt><dd>2<\/dd>/);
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

test('a message about rights needs no code, is saved whole, and is shown only on the counts page', async () => {
  const { ask, enter, saved, env } = setUp();
  env.LIMIT = { limit: async () => ({ success: true }) };
  const form = await ask('/copyright');
  assert.equal(form.status, 200);
  assert.ok((await form.text()).includes('data-claim'));
  const send = (body: unknown) => ask('/copyright', { method: 'POST', body: JSON.stringify(body) });
  const good = { name: 'דנה', owner: 'אתר <b>', email: 'dana@example.com', link: '/e/budget', text: ' להסיר ' };
  assert.equal((await send({ ...good, extra: 'x' })).status, 201);
  const kept = () => [...saved].filter(([k]) => k.startsWith('claim:'));
  const { at, ...rest } = JSON.parse(String(kept()[0]![1].value));
  assert.deepEqual(rest, { ...good, text: 'להסיר' });
  assert.ok(Date.parse(at));
  for (const bad of [null, {}, { ...good, email: 'x' }, { ...good, name: ' ' }, { ...good, text: 'x'.repeat(3001) }]) {
    assert.equal((await send(bad)).status, 400);
  }
  const owner = (await enter('counts 2', '/stats')).headers.getSetCookie()[0]!.split(';')[0]!;
  const page = async () => (await ask('/stats', { headers: { Cookie: owner } })).text();
  const html = await page();
  assert.ok(html.includes('dana@example.com') && html.includes('אתר &#60;b&#62;') && html.includes('ממתין לטיפול'));
  saved.set(`checked:${kept()[0]![0]}`, { value: 'הוסר' });
  assert.ok((await page()).includes('טופל. <bdi>הוסר</bdi>'));
  for (let i = 1; i < 20; i++) await send(good);
  assert.equal((await send(good)).status, 503);
});

test('the counts page shows the reports as text, and what was found', async () => {
  const { ask, enter, entered, saved } = setUp();
  const owner = (await enter('counts 2', '/stats')).headers.getSetCookie()[0]!.split(';')[0]!;
  const page = async () => (await ask('/stats', { headers: { Cookie: owner } })).text();
  assert.ok((await page()).includes('עוד לא נשלחו דיווחים'));
  const headers = await entered();
  await ask('/report', { method: 'POST', headers, body: JSON.stringify({ slug: 'budget', text: '<script>x</script>' }) });
  await ask('/report', { method: 'POST', headers, body: JSON.stringify({ slug: 'gone', text: 'התאריך שגוי' }) });
  let html = await page();
  assert.ok(html.includes('&#60;script&#62;x') && !html.includes('<script>x'));
  assert.ok(html.includes('<a href="/e/budget">אושר התקציב</a>') && html.includes('<bdi>gone</bdi>') && !html.includes('href="/e/gone"'));
  assert.equal(html.match(/>ממתין לבדיקה</g)?.length, 2);
  const [key] = [...saved].find(([k, v]) => k.startsWith('report:') && String(v.value).includes('gone'))!;
  saved.set(`checked:${key}`, { value: 'התאריך <b>תוקן' });
  html = await page();
  assert.ok(html.includes('נבדק. <bdi>התאריך &#60;b&#62;תוקן</bdi>') && html.includes('2 דיווחים מהקוראים, אחד ממתין לבדיקה'));
});

test('an event that left the home page stays in the archive as long as its page', async () => {
  const build = (list: EventView[], now: string, archive = site.archive) =>
    buildSite(list, { email: 'editor@example.com', iconCss: '', archive, now: new Date(now) });
  const paths = (s: typeof site) => s.pages.map(p => p.path);
  assert.ok(!paths(site).includes('/archive') && !site.pages.at(-1)!.body.includes('/archive'));
  const first = await build(events, '2026-12-28T12:00:00Z');
  const next: EventView[] = [{ ...events[0]!, slug: 'other' }];
  const second = await build(next, '2026-12-29T12:00:00Z', first.archive);
  assert.deepEqual(second.archive.map(e => e.slug), ['other', 'budget']);
  const page = second.pages.find(p => p.path === '/archive')!.body as string;
  assert.ok(page.includes('href="/e/budget"') && !page.includes('href="/e/other"'));
  // Its small picture is a file that the first build stored.
  assert.ok(first.files.some(f => page.includes(`src="${f.path}"`)));
  assert.ok(second.pages.at(-1)!.body.includes('href="/archive"'));
  assert.ok(!paths(await build(next, '2027-01-27T12:00:00Z', second.archive)).includes('/archive'));
});

test('an overtaken event is in the archive and not on the home page, and the two pages lead to each other', async () => {
  const old: EventView = { ...events[0]!, slug: 'old', title: 'ישנה', later: { slug: 'budget', title: 'חדשה' } };
  const built = await buildSite([{ ...events[0]!, earlier: [{ slug: 'old', title: 'ישנה' }] }, old], { email: 'editor@example.com', iconCss: '' });
  const page = (path: string) => built.pages.find(p => p.path === path)!.body as string;
  assert.ok(!page('/').includes('/e/old') && !page('/timeline').includes('/e/old'));
  assert.ok(page('/archive').includes('href="/e/old"') && !page('/archive').includes('href="/e/budget"'));
  assert.ok(page('/e/old').includes('התפתחות חדשה: <a href="/e/budget">'));
  assert.ok(page('/e/budget').includes('<li><a href="/e/old">ישנה</a></li>'));
  assert.deepEqual(built.archive.map(e => e.slug), ['budget', 'old']);
});
