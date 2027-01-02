import assert from 'node:assert/strict';
import { test } from 'node:test';
import { articleId } from '../src/article.ts';
import { handled, newEvents, reasonToWait } from '../src/check-update.ts';
import type { Event } from '../src/cluster.ts';
import { known } from '../src/site/publish-known.ts';

test('an event is new when the editor has seen none of its articles, and only the first five count', () => {
  const event = (...urls: string[]) => ({ id: urls[0], articles: urls.map((url) => ({ url })) }) as Event;
  const events = [event('a1', 'a2'), event('b1'), event('c1'), event('d1'), event('e1'), event('f1')];
  const edits = { events: [{ read: [articleId('a2')] }, { read: [articleId('d1')] }], skipped: [{ read: [articleId('b1')], why: '' }] } as never;
  assert.deepEqual(newEvents(events, known(edits, [], new Date())).map((e) => e.id), ['c1', 'e1']);
});

test('an event that a later one overtook takes no place among the first five', () => {
  const event = (...urls: string[]) => ({ id: urls[0], articles: urls.map((url) => ({ url })) }) as Event;
  const events = [event('a1', 'a2', 'a3'), event('b1'), event('c1'), event('d1'), event('e1'), event('f1')];
  const seen = (url: string, more = {}) => ({ slug: url, read: [articleId(url)], ...more });
  const old = { slug: 'old', read: ['a1', 'a2'].map(articleId), overtakenBy: 'b1' };
  const edits = (first: object) => ({ events: [first, ...['b1', 'c1', 'd1', 'e1'].map((u) => seen(u))], skipped: [] }) as never;
  assert.deepEqual(newEvents(events, known(edits(old), [], new Date())).map((e) => e.id), ['f1']);
  assert.deepEqual(newEvents(events, known(edits({ ...old, overtakenBy: undefined }), [], new Date())), []);
});

test('an update does not start near another one', () => {
  const wait = (now: string, updated: string, fired?: string) => reasonToWait(new Date(`2026-12-29T${now}:00Z`), `2026-12-29T${updated}:00Z`, fired && `2026-12-29T${fired}:00Z`);
  assert.equal(wait('10:15', '09:30'), undefined);
  assert.match(wait('10:14', '09:30')!, /updated a short time ago/);
  assert.match(wait('10:15', '08:42', '09:31')!, /started a short time ago/);
  // No hour of the day holds an update back.
  assert.equal(wait('05:50', '05:00'), undefined);
  assert.equal(wait('19:50', '19:00'), undefined);
});

test('an event starts one update, and another one only when the site did not change', () => {
  const fired = { at: '2026-12-29T10:00:00.000Z', ids: ['a'], siteAt: '2026-12-29T09:00:00.000Z' };
  assert.deepEqual(handled(fired, '2026-12-29T10:05:00.000Z'), ['a']);
  assert.deepEqual(handled(fired, fired.siteAt), []);
  assert.deepEqual(handled({}, fired.siteAt), []);
});

test('a publish without new articles does not count as an update', () => {
  const now = new Date('2026-12-29T12:00:00Z');
  const at = (...times: string[]) => known({ events: [], skipped: [] }, times.map((t) => ({ publishedAt: `2026-12-29T${t}:00.000Z` })), now).at;
  assert.equal(at('09:00', '10:30'), '2026-12-29T10:30:00.000Z');
  // An outlet can give a time that has not come yet.
  assert.equal(at('10:30', '13:00'), '2026-12-29T10:30:00.000Z');
});
