import assert from 'node:assert/strict';
import { test } from 'node:test';
import { articleId } from '../src/article.ts';
import { newEvents, reasonToWait } from '../src/check-update.ts';
import type { Event } from '../src/cluster.ts';
import { known } from '../src/site/publish-known.ts';

test('an event is new when the editor has seen none of its articles, and only the first five count', () => {
  const event = (...urls: string[]) => ({ id: urls[0], articles: urls.map((url) => ({ url })) }) as Event;
  const events = [event('a1', 'a2'), event('b1'), event('c1'), event('d1'), event('e1'), event('f1')];
  const edits = { events: [{ read: [articleId('a2')] }, { read: [articleId('d1')] }], skipped: [{ read: [articleId('b1')], why: '' }] } as never;
  assert.deepEqual(newEvents(events, known(edits, new Date())).map((e) => e.id), ['c1', 'e1']);
});

test('an update does not start near another one', () => {
  // Israel is two hours ahead of UTC in December.
  const wait = (now: string, updated: string, fired?: string) => reasonToWait(new Date(`2026-12-29T${now}:00Z`), `2026-12-29T${updated}:00Z`, fired && `2026-12-29T${fired}:00Z`);
  assert.equal(wait('09:50', '08:42'), undefined);
  assert.match(wait('09:00', '08:42')!, /updated a short time ago/);
  assert.match(wait('09:50', '08:42', '09:30')!, /started a short time ago/);
  assert.match(wait('19:46', '18:42')!, /22:00 is about to start/);
  assert.match(wait('20:10', '18:42')!, /22:00 is running/);
  assert.equal(wait('20:45', '20:12'), undefined);
  assert.match(wait('05:50', '03:12')!, /08:00 is about to start/);
});
