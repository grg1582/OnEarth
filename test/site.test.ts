import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Card, EventView } from '../src/site/model.ts';
import { coveredGroups, eventPage, home, openingGroup } from '../src/site/render.ts';

const card = (over: Partial<Card> = {}): Card => ({
  sourceId: 'ynet', url: 'https://example.com/a', title: 'כותרת', intro: '', translated: false,
  publishedAt: '2026-12-28T10:00:00.000Z', ...over,
});
const event = (over: Partial<EventView> = {}): EventView => ({
  slug: 'a', title: 'אירוע', topic: 'כלכלה', facts: 'עובדות', updatedAt: '2026-12-28T10:00:00.000Z',
  sides: { center: { points: ['נקודה'], cards: [card()] }, left: { points: [], cards: [card({ sourceId: 'haaretz' })] } },
  ...over,
});
const href = (page: string) => `/${page}`;

test('a side with no coverage gets a disabled button and no panel', () => {
  const html = eventPage(event(), href);
  assert.equal(html.match(/ disabled>/g)?.length, 3);
  assert.equal(html.match(/role="tabpanel"/g)?.length, 2);
  assert.ok(!html.includes('id="a-right"'));
});

test('exactly one summary is open, and it belongs to a side with coverage', () => {
  for (const slug of ['a', 'b', 'c', 'd']) {
    const e = event({ slug });
    assert.ok(coveredGroups(e).includes(openingGroup(e)!));
    assert.equal(eventPage(e, href).match(/aria-selected="true"/g)?.length, 1);
  }
});

test('a side without a summary says so and still lists its articles', () => {
  const html = eventPage(event(), href);
  assert.ok(html.includes('אין כרגע סיכום לקבוצה הזאת'));
  assert.ok(html.includes('הארץ'));
});

test('text from outlets cannot add markup or script links', () => {
  const bad = event({
    title: '<script>x</script>',
    sides: { center: { points: ['<img onerror=x>'], cards: [card({ title: '"><b>', url: 'javascript:alert(1)' })] } },
  });
  const html = eventPage(bad, href) + home([bad], href);
  assert.ok(!/<script|<img|<b>|javascript:/.test(html));
});
