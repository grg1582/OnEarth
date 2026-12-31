import assert from 'node:assert/strict';
import { test } from 'node:test';
import { articleId, type Article } from '../src/article.ts';
import { cluster, findEvents, join, LEADERS, placeStories, rejoin, score, separate, toEvents } from '../src/cluster.ts';
import { FRONT_PAGES, parseOpening } from '../src/front-pages.ts';
import { SOURCES } from '../src/sources.ts';
import { mergeArticles } from '../src/store.ts';
import { isInScope } from '../src/topic.ts';

const article = (over: Partial<Article>): Article => ({
  url: 'https://x.example/news/1', sourceId: 'ynet', group: 'center', lang: 'he', title: 't', excerpt: '',
  categories: [], publishedAt: '2026-12-28T10:00:00.000Z', ...over,
});

test('joins similar vectors and keeps the others apart', () => {
  const v = [[1, 0], [0.96, 0.28], [0, 1], [0.28, 0.96]].map((x) => Float32Array.from(x));
  assert.deepEqual(cluster(v, 0.9).map((c) => c.sort()), [[0, 1], [2, 3]]);
  assert.equal(cluster(v, 0.99).length, 4);
  assert.deepEqual(cluster([], 0.5), []);
});

test('ranks events by the number of outlets, and drops those with one outlet', () => {
  const list = [
    article({ url: 'a1', sourceId: 'ynet' }), article({ url: 'a2', sourceId: 'n12' }), article({ url: 'a3', sourceId: 'srugim', group: 'right' }),
    article({ url: 'b1', sourceId: 'haaretz', group: 'left' }), article({ url: 'b2', sourceId: 'kipa', group: 'right' }),
    article({ url: 'c1', sourceId: 'jdn', group: 'haredi' }), article({ url: 'c2', sourceId: 'jdn', group: 'haredi' }),
  ];
  const events = toEvents(list, [[3, 4], [5, 6], [0, 1, 2]], new Date('2026-12-28T12:00:00Z'), [], 2);
  assert.deepEqual(events.map((e) => e.id), ['a1', 'b1']);
});

test('a recent event comes before an older one with more outlets, and a repeated article counts once', () => {
  const at = (hour: number) => `2026-12-28T${String(hour).padStart(2, '0')}:00:00.000Z`;
  const list = [
    ...['haaretz', 'kipa', 'n12'].map((sourceId, i) => article({ url: `a${i}`, sourceId, publishedAt: at(4) })),
    article({ url: 'b1', sourceId: 'jdn', publishedAt: at(11) }), article({ url: 'b2', sourceId: 'jdn', publishedAt: at(11) }), article({ url: 'b3', sourceId: 'ynet', publishedAt: at(11) }),
    article({ url: 'c1', sourceId: 'jdn', publishedAt: '2026-12-27T08:00:00.000Z' }), article({ url: 'c2', sourceId: 'ynet', publishedAt: '2026-12-27T08:00:00.000Z' }),
  ];
  const events = toEvents(list, [[0, 1, 2], [3, 4, 5], [6, 7]], new Date(at(12)), [], 2);
  assert.deepEqual(events.map((e) => [e.id, e.articles.length]), [['b1', 2], ['a0', 3]]);
});

test('a place on a home page counts less as the report and the event get older', () => {
  const now = new Date('2026-12-28T12:00:00Z');
  const event = (publishedAt: string, front: Record<string, number>) => ({ articles: [article({ publishedAt })], front });
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  const center = 3; // home pages that are read on this side
  const cover = 1 / 6;
  // ynet and N12 lead the center together, so each gives half of the 2 more points of a leading outlet.
  near(score(event(now.toISOString(), { ynet: 1 }), now), 2 / center + cover + 1);
  // That part does not fade while the story is still there.
  near(score(event('2026-12-28T08:00:00.000Z', { ynet: 1 }), now), (2 / center + cover) / 2 * 0.5 ** (4 / 8) + 1);
  // The feed of an outlet can lack the story that its home page shows.
  near(score(event(now.toISOString(), { n12: 2 }), now), 2 / center / 2 + cover + 1 / 2);
  // A side with more outlets does not weigh more: all three home pages of the center give 2 together, and its leaders 2 more.
  near(score(event(now.toISOString(), { ynet: 1, maariv: 1, n12: 1 }), now), 4 + cover);
  near(score(event(now.toISOString(), { haaretz: 1 }), now), 4 + cover);
  near(score(event(now.toISOString(), { kikar: 1, kore: 1 }), now), 2 + cover);
  near(score(event(now.toISOString(), { kikar: 1 }), now), 1 / 2 + cover);
  // On the right the more popular home page counts more, and both together still give 2. Walla leads there.
  near(score(event(now.toISOString(), { walla: 1 }), now), 2 * (6 / 8) + cover + 2);
  near(score(event(now.toISOString(), { srugim: 1 }), now), 2 * (2 / 8) + cover);
  near(score(event(now.toISOString(), { walla: 1, srugim: 1 }), now), 4 + cover);
  // Three outlets have reported on it since the morning, and each has a new report from this minute.
  const sources = ['ynet', 'haaretz', 'kipa'];
  const morning = sources.map((sourceId, i) => article({ url: `m${i}`, sourceId, publishedAt: '2026-12-28T00:00:00.000Z' }));
  const followUps = sources.map((sourceId, i) => article({ url: `f${i}`, sourceId, publishedAt: now.toISOString() }));
  // One of six outlets in the center and one of four on the left. On the right, Kipa counts 1 of 13 by readers.
  near(score({ articles: [...morning, ...followUps], front: {} }, now), (1 / 6 + 1 / 4 + 1 / 13) * 0.5 ** (12 / 8));
});

test('the home page of every leading outlet is read, and it belongs to its side', () => {
  for (const [group, ids] of Object.entries(LEADERS)) {
    for (const id of ids) {
      assert.ok(FRONT_PAGES.some((p) => p.sourceId === id), id);
      assert.equal(SOURCES.find((s) => s.id === id)?.group, group);
    }
  }
});

test('an article that a search found counts like one that was read', () => {
  const now = new Date('2026-12-28T12:00:00Z');
  const event = { articles: [article({ sourceId: 'haaretz', publishedAt: now.toISOString() })], front: {} };
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  // Before a search, one of the four outlets of the left that can be read. After it, of all eight.
  near(score(event, now), 1 / 4);
  near(score(event, now, []), 1 / 8);
  near(score(event, now, [{ sourceId: 'davar', at: now.toISOString() }, { sourceId: 'zman', at: '2026-12-28T08:00:00.000Z' }]), 2.5 / 8);
});

test('an event that popular outlets show first comes before one with more coverage', () => {
  const list = [
    article({ url: 'https://a.example/1' }), article({ url: 'https://a.example/2', sourceId: 'n12' }), article({ url: 'https://a.example/3', sourceId: 'maariv' }),
    article({ url: 'https://b.example/1' }), article({ url: 'https://b.example/2', sourceId: 'n12' }),
  ];
  const vectors = [[1, 0], [1, 0], [1, 0], [0, 1], [0, 1]].map((x) => Float32Array.from(x));
  const clusters = [[0, 1, 2], [3, 4]];
  const story = (sourceId: string, place: number, url: string) => ({ sourceId, place, url, title: 't' });
  const stories = [story('n12', 1, 'https://www.b.example/2/?ref=home'), story('walla', 2, 'https://w.example/9'), story('walla', 3, 'https://b.example/1'), story('ynet', 1, 'https://y.example/7')];
  const find = (chosen?: Map<string, number>) => findEvents(stories, [[1, 0], [0.6, 0.8], [1, 0], [-1, 0]].map((x) => Float32Array.from(x)), list, vectors, clusters, chosen);
  assert.deepEqual(find(), [1, 1, 1, undefined]);
  // The editor's choice comes first.
  assert.deepEqual(find(new Map([[articleId(stories[0]!.url), 0], [articleId(stories[3]!.url), 0]])), [0, 1, 1, 0]);
  const places = placeStories(stories, find(), clusters);
  // By address, by headline, a lower place of the same outlet, and a story that belongs to no event.
  assert.deepEqual(places, [{}, { n12: 1, walla: 2 }]);
  const now = new Date('2026-12-28T12:00:00Z');
  assert.deepEqual(toEvents(list, clusters, now, places, 3).map((e) => e.id), ['https://b.example/1', 'https://a.example/1']);
  assert.deepEqual(toEvents(list, clusters, now, [], 3).map((e) => e.id), ['https://a.example/1']);
});

test('keeps the first time seen, takes a changed headline, and drops old articles', () => {
  const now = new Date('2026-12-28T12:00:00Z');
  const merged = mergeArticles(
    [article({ url: 'a', publishedAt: '2026-12-28T09:00:00.000Z' }), article({ url: 'old', publishedAt: '2026-12-26T11:00:00.000Z' })],
    [article({ url: 'a', title: 'new', publishedAt: '2026-12-28T09:30:00.000Z' })], now);
  assert.deepEqual(merged.map((a) => [a.url, a.title, a.publishedAt]), [['a', 'new', '2026-12-28T09:00:00.000Z']]);
});

test('leaves out sport and lifestyle, and keeps politics and health policy', () => {
  assert.equal(isInScope(article({ url: 'https://x.example/sport/soccer/article/1' })), false);
  assert.equal(isInScope(article({ categories: ['לייף סטייל/אופנה'] })), false);
  assert.equal(isInScope(article({ url: 'https://x.example/news/politics/article/1', categories: ['פוליטי'] })), true);
  assert.equal(isInScope(article({ categories: ['בריאות'] })), true);
  // A tag deep in the list is not a section.
  assert.equal(isInScope(article({ categories: ['חדשות', 'צבא', 'ספורט'] })), true);
});

test('an event that was written about stays whole when its articles are split', () => {
  assert.deepEqual(rejoin([[0, 1, 5], [2, 3], [4]], [[0, 1, 2]]), [[0, 1, 5, 2], [3], [4]]);
  assert.deepEqual(rejoin([[0, 1], [2]], [[2], []]), [[0, 1], [2]]);
});

test('a dropped article leaves its event, and stays in another one', () => {
  assert.deepEqual(separate([[0, 1, 2], [3, 4]], [{ kept: [0, 1], dropped: [2, 4] }]), [[0, 1], [2], [3, 4]]);
});

test('the start of an article is read from its description and its first lines', () => {
  const html = '<meta charset="utf-8"><meta name="description" content="מה &quot;קרה&quot;"/><script>{"articleBody":"שורה \\"ראשונה\\" <b>כאן</b>"}</script>';
  assert.equal(parseOpening(html), 'מה "קרה" שורה "ראשונה" כאן');
  assert.equal(parseOpening('<p>ללא תיאור</p>'), '');
});

test('the article of a story that the editor placed moves into the event', () => {
  assert.deepEqual(join([[0, 1], [2], [3, 4]], 2, 1), [[0, 1, 2], [3, 4]]);
  assert.deepEqual(join([[0, 1], [2]], 1, 0), [[0, 1], [2]]);
});

test('a missing side does not lower an event', () => {
  const at = (n: number, group: 'center' | 'left' | 'right', sourceId: string) => article({ url: `https://${n}.example/a`, group, sourceId });
  const list = [
    at(1, 'center', 'ynet'), at(2, 'left', 'haaretz'), at(3, 'right', 'kipa'),
    at(4, 'center', 'ynet'), at(5, 'center', 'maariv'), at(6, 'center', 'globes'), at(7, 'center', 'n12'),
  ];
  // One of five outlets, one of three and one small one on the right are less than four of five in one side.
  assert.equal(toEvents(list, [[0, 1, 2], [3, 4, 5, 6]], new Date(list[0]!.publishedAt), [], 2)[0]!.groups.length, 1);
});
