import assert from 'node:assert/strict';
import { test } from 'node:test';
import { articleId, type Article } from '../src/article.ts';
import type { Event } from '../src/cluster.ts';
import type { Group } from '../src/sources.ts';
import { findFor, problems, toView, untranslated, type Edit } from '../src/edit.ts';

const article = (over: Partial<Article>): Article => ({
  url: 'https://x.example/right', sourceId: 'kipa', group: 'right', lang: 'he', title: 'השר הודיע על רפורמה במחירי הדיור',
  excerpt: 'לפי השר, 40 אלף דירות ייבנו עד 2028', categories: [], publishedAt: '2026-12-28T10:00:00.000Z', ...over,
});
const right = article({});
const arab = article({ url: 'https://x.example/arab', sourceId: 'arab48', group: 'arab', lang: 'ar', title: 'الوزير يعلن عن إصلاح', excerpt: '' });
const left = article({ url: 'https://x.example/left', sourceId: 'haaretz', group: 'left', title: 'הרפורמה בדיור', excerpt: '' });
const event: Event = { id: right.url, articles: [right, left, arab], sourceIds: ['kipa', 'haaretz', 'arab48'], groups: ['right', 'left', 'arab'], front: {} };
const id = (a: Article) => articleId(a.url);
const edit = (over: Partial<Edit> = {}): Edit => ({
  slug: 'housing', title: 'שר השיכון הציג תוכנית לדיור', topic: 'כלכלה', read: [], hebrew: { [id(arab)]: 'השר מודיע על רפורמה' },
  points: { right: [{ text: 'השר מבטיח 40 אלף דירות.', from: [id(right)] }] }, ...over,
});
const inRight = (text: string, from = [id(right)]) => problems(event, edit({ points: { right: [{ text, from }] } }));

test('a summary that agrees with its articles has no problems', () => {
  assert.deepEqual(problems(event, edit()), []);
});

test('finds a number, a quotation, a copied sentence, an outlet name and a source from another side', () => {
  assert.match(inRight('השר מבטיח 50 אלף דירות.')[0]!.text, /^50 not in/);
  assert.match(inRight('השר אמר: "נבנה".')[0]!.text, /^quotation/);
  assert.match(inRight('השר הודיע על רפורמה במחירי הדיור.')[0]!.text, /^copied/);
  assert.match(inRight('לפי סרוגים, השר מבטיח דירות.')[0]!.text, /^names סרוגים/);
  assert.match(inRight('השר מבטיח דירות.', [id(left)])[0]!.text, /^not from this side/);
  assert.match(inRight('השר מבטיח דירות.', [])[0]!.text, /^not from this side/);
});

test('a side with a problem keeps its headlines and loses its summary', () => {
  const view = toView(event, edit({ points: { right: [{ text: 'השר מבטיח 50 אלף דירות.', from: [id(right)] }] } }));
  assert.deepEqual(view.sides.right!.points, []);
  assert.equal(view.sides.right!.cards.length, 1);
});

test('an Arabic article is shown only with a Hebrew headline, and a dropped one is not shown', () => {
  assert.deepEqual(untranslated(event, edit()), []);
  const view = toView(event, edit({ hebrew: {}, dropped: [id(left)] }));
  assert.deepEqual(Object.keys(view.sides), ['right']);
  assert.equal(toView(event, edit()).sides.arab!.cards[0]!.title, 'השר מודיע על רפורמה');
});

test('a link must lead to the site of its outlet', () => {
  const link = (url: string) => problems(event, edit({ links: [{ sourceId: 'now14', url, title: 'כותרת' }] }));
  assert.deepEqual(link('https://www.c14.co.il/article/1'), []);
  assert.equal(link('https://c14.co.il.example.com/article/1').length, 1);
  assert.equal(link('not a link').length, 1);
});

test('an event is matched with what was written about it by the articles they share', () => {
  const [a, b] = [{ read: [id(right)] }, { read: [id(right), id(left)] }];
  assert.equal(findFor(event, [a, b]), b);
  assert.equal(findFor(event, [{ read: ['0000000'] }]), undefined);
});

const two = { right: [{ text: 'השר מבטיח 40 אלף דירות.', from: [id(right)] }], left: [{ text: 'יש ספק אם התוכנית תצליח.', from: [id(left)] }] };
const compared = (text: string, sides: Group[] = ['right']): Edit => edit({
  points: two, comparison: { differences: [{ subject: 'מה יקרה לדיור', views: [{ sides, text }, { sides: ['left'], text: 'לא בטוח שהתוכנית תצליח.' }] }] },
});

test('two summaries need a comparison, and one does not', () => {
  assert.deepEqual(problems(event, edit({ points: two })), [{ part: 'comparison', text: 'missing' }]);
  assert.deepEqual(problems(event, compared('ייבנו 40 אלף דירות.')), []);
  assert.ok(toView(event, compared('ייבנו 40 אלף דירות.')).comparison);
});

test('a comparison says only what the summaries say, and leaves no side out', () => {
  const first = (e: Edit) => problems(event, e)[0]!.text;
  assert.match(first(compared('ייבנו 50 אלף דירות.')), /^50 not in the summary of right/);
  assert.match(first(compared('ייבנו דירות.', ['arab'])), /^arab has no summary/);
  assert.match(first(compared('ייבנו דירות.', ['left'])), /^a side appears twice/);
  const without = compared('ייבנו דירות.');
  without.comparison!.differences[0]!.views.shift();
  assert.deepEqual(problems(event, without).map(p => p.text), ['fewer than two views: מה יקרה לדיור', 'right is left out']);
});

test('a comparison is not shown when it or one of its summaries has a problem', () => {
  const view = toView(event, compared('ייבנו 50 אלף דירות.'));
  assert.equal(view.comparison, undefined);
  assert.equal(view.sides.right!.points.length, 1);
  const wrong = compared('ייבנו 40 אלף דירות.');
  wrong.points = { ...two, right: [{ text: 'השר מבטיח 60 אלף דירות.', from: [id(right)] }] };
  assert.equal(toView(event, wrong).comparison, undefined);
});
