import assert from 'node:assert/strict';
import { test } from 'node:test';
import { articleId } from '../src/article.ts';
import { handled, newEvents } from '../src/check-update.ts';
import type { Event } from '../src/cluster.ts';
import { known } from '../src/site/publish-known.ts';

test('an event is new when the editor has seen none of its articles, and only the first five count', () => {
  const event = (...urls: string[]) => ({ id: urls[0], articles: urls.map((url) => ({ url })) }) as Event;
  const events = [event('a1', 'a2'), event('b1'), event('c1'), event('d1'), event('e1'), event('f1')];
  const edits = { events: [{ read: [articleId('a2')] }, { read: [articleId('d1')] }], skipped: [{ read: [articleId('b1')], why: '' }] } as never;
  assert.deepEqual(newEvents(events, known(edits, [], new Date())).map((e) => e.id), ['c1', 'e1']);
});

test('an event asks for one update, and for another one when the site did not change after it', () => {
  const reported = { a: '2026-12-29T10:00:00.000Z', b: '2026-12-29T10:20:00.000Z' };
  assert.deepEqual(handled(reported, '2026-12-29T10:15:00.000Z'), ['a']);
  assert.deepEqual(handled(reported, '2026-12-29T09:00:00.000Z'), []);
});

test('a publish without new articles does not count as an update', () => {
  const now = new Date('2026-12-29T12:00:00Z');
  const at = (...times: string[]) => known({ events: [], skipped: [] }, times.map((t) => ({ publishedAt: `2026-12-29T${t}:00.000Z` })), now).at;
  assert.equal(at('09:00', '10:30'), '2026-12-29T10:30:00.000Z');
  // An outlet can give a time that has not come yet.
  assert.equal(at('10:30', '13:00'), '2026-12-29T10:30:00.000Z');
});
