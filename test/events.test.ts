import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Article } from '../src/article.ts';
import { cluster, toEvents, rejoin } from '../src/cluster.ts';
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

test('ranks events by the number of outlets, then of groups, and drops those with one outlet', () => {
  const list = [
    article({ url: 'a1', sourceId: 'ynet' }), article({ url: 'a2', sourceId: 'n12' }), article({ url: 'a3', sourceId: 'maariv' }),
    article({ url: 'b1', sourceId: 'haaretz', group: 'left' }), article({ url: 'b2', sourceId: 'kipa', group: 'right' }),
    article({ url: 'c1', sourceId: 'jdn', group: 'haredi' }), article({ url: 'c2', sourceId: 'jdn', group: 'haredi' }),
    article({ url: 'd1', sourceId: 'ynet' }), article({ url: 'd2', sourceId: 'n12' }),
  ];
  const events = toEvents(list, [[7, 8], [3, 4], [5, 6], [0, 1, 2]], new Date('2026-12-28T12:00:00Z'));
  assert.deepEqual(events.map((e) => e.id), ['a1', 'b1', 'd1']);
});

test('ranks events by the coverage of the last day, and counts a repeated article once', () => {
  const old = '2026-12-27T08:00:00.000Z';
  const list = [
    article({ url: 'a1', sourceId: 'haaretz', group: 'left', publishedAt: old }), article({ url: 'a2', sourceId: 'kipa', group: 'right', publishedAt: old }),
    article({ url: 'a3', sourceId: 'ynet' }), article({ url: 'a4', sourceId: 'n12' }),
    article({ url: 'b1', sourceId: 'jdn', group: 'haredi' }), article({ url: 'b2', sourceId: 'jdn', group: 'haredi' }), article({ url: 'b3', sourceId: 'ynet' }),
    article({ url: 'c1', sourceId: 'jdn', group: 'haredi', publishedAt: old }), article({ url: 'c2', sourceId: 'ynet', publishedAt: old }),
  ];
  const events = toEvents(list, [[0, 1, 2, 3], [4, 5, 6], [7, 8]], new Date('2026-12-28T12:00:00Z'));
  assert.deepEqual(events.map((e) => [e.id, e.articles.length]), [['b1', 2], ['a1', 4]]);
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
