import assert from 'node:assert/strict';
import { test } from 'node:test';
import { articleId, type Article } from '../src/article.ts';
import type { Event } from '../src/cluster.ts';
import type { Group } from '../src/sources.ts';
import { findFor, laterOf, problems, tooClose, tooLong, toView, unsummarised, untranslated, withLead, type Edit } from '../src/edit.ts';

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
  // An article that the editor dropped is about something else.
  assert.equal(findFor(event, [{ read: [id(right)], dropped: [id(right)] }]), undefined);
});

const two = { right: [{ text: 'השר מבטיח 40 אלף דירות.', from: [id(right)] }], left: [{ text: 'יש ספק אם התוכנית תצליח.', from: [id(left)] }] };
const overview = [{ text: 'בימין הדגש הוא על ההבטחה.', from: [id(right)] }, { text: 'בשמאל יש ספק.', from: [id(left)] }];
const compared = (text: string, sides: Group[] = ['right']): Edit => edit({
  points: two, comparison: { overview, differences: [{ subject: 'מה יקרה לדיור', views: [{ sides, text }, { sides: ['left'], text: 'לא בטוח שהתוכנית תצליח.' }] }] },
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

test('the overview of a comparison rests on articles of every side with a summary', () => {
  const found = (points: typeof overview) => {
    const e = compared('ייבנו 40 אלף דירות.');
    e.comparison!.overview = points;
    return problems(event, e).map(p => p.text);
  };
  assert.deepEqual(found([overview[0]!, overview[0]!]), ['left is left out of the overview']);
  assert.match(found([...overview, { text: 'בימין מדברים על 50 אלף דירות.', from: [id(right)] }])[0]!, /^50 not in its articles/);
  assert.match(found([...overview, { text: 'בימין מרוצים.', from: ['0000000'] }])[0]!, /^not from this event's articles/);
});

test('a side with only a headline gets its summary from it, and one without a summary is reported', () => {
  const link = { sourceId: 'zman', url: 'https://www.zman.co.il/live/1/', title: 'ספק אם יהיו 40 אלף דירות' };
  const linked = (over: Partial<Edit>) => edit({ dropped: [id(left)], links: [link], ...over });
  assert.deepEqual(unsummarised(event, linked({})), ['left', 'arab']);
  const points = { right: two.right, left: [{ text: 'לא ברור אם ייבנו 40 אלף דירות.', from: [articleId(link.url)] }] };
  assert.deepEqual(problems(event, linked({ points })).filter(p => p.part === 'left'), []);
  assert.equal(toView(event, linked({ points })).sides.left!.cards[0]!.headlineUsed, true);
  assert.equal(toView(event, linked({})).sides.left!.cards[0]!.headlineUsed, undefined);
});

test('a comparison is not shown when it or one of its summaries has a problem', () => {
  const view = toView(event, compared('ייבנו 50 אלף דירות.'));
  assert.equal(view.comparison, undefined);
  assert.equal(view.sides.right!.points.length, 1);
  const wrong = compared('ייבנו 40 אלף דירות.');
  wrong.points = { ...two, right: [{ text: 'השר מבטיח 60 אלף דירות.', from: [id(right)] }] };
  assert.equal(toView(event, wrong).comparison, undefined);
});

test('the first event has articles from the right, the center and the left', () => {
  const view = (slug: string, groups: Group[]) => ({ slug, sides: Object.fromEntries(groups.map(g => [g, { points: [], cards: [{}] }])) }) as never;
  const order = (...views: [string, Group[]][]) => withLead(views.map(v => view(...v))).map(v => v.slug);
  assert.deepEqual(order(['a', ['center', 'left', 'arab']], ['b', ['right']], ['c', ['right', 'center', 'left']], ['d', ['right', 'center', 'left', 'haredi']]), ['c', 'a', 'b', 'd']);
  assert.deepEqual(order(['a', ['center']], ['b', ['right']]), ['a', 'b']);
});

test('a sentence that only changes a few words of an article is too close, and stays on a page that has it', () => {
  const long = article({ excerpt: 'הממשלה אישרה אתמול את תקציב המדינה לשנת 2027 אחרי דיון של עשר שעות, למרות ההתנגדות של שר האוצר' });
  const about: Event = { ...event, articles: [long] };
  const near = edit({ points: { right: [{ text: 'הממשלה אישרה השבוע את התקציב לשנת 2027 אחרי דיון ארוך של עשר שעות.', from: [id(long)] }] } });
  assert.match(tooClose(about, near)[0]!, /^right: too close/);
  assert.equal(toView(about, near).sides.right!.points.length, 1);
  assert.deepEqual(tooClose(about, edit({ points: { right: [{ text: 'התקציב עבר, ושר האוצר התנגד.', from: [id(long)] }] } })), []);
});

test('a summary that rests on one article is one sentence', () => {
  const other = article({ url: 'https://x.example/right2' });
  const written = (...points: [string, Article[]][]) => edit({ points: { right: points.map(([text, from]) => ({ text, from: from.map(id) })) } });
  const one = written(['השר מבטיח 40 אלף דירות.', [right]]);
  assert.deepEqual(tooLong(one), []);
  assert.deepEqual(tooLong(written(['השר מבטיח דירות. הן ייבנו עד 2028.', [right]])), ['right']);
  assert.deepEqual(tooLong(written(['השר מבטיח דירות.', [right]], ['הן ייבנו עד 2028.', [right]])), ['right']);
  const two = written(['השר מבטיח דירות.', [right]], ['הן ייבנו עד 2028.', [other]]);
  assert.deepEqual(tooLong(two), []);
});

test('the summary of a side with one article gives way to the outlet\'s own, when that outlet approved it', () => {
  const text = 'השר הציג היום תוכנית חדשה לבניית דירות, ובאוצר מתנגדים לה.';
  const approved = new Set(['kipa', 'kikar']);
  const own = (over: Partial<Article>, points: Edit['points'] = {}) => {
    const a = article({ excerpt: text, ...over });
    return toView({ ...event, articles: [a] }, edit({ points }), approved).sides[a.group]?.own?.text;
  };
  assert.equal(own({}), text);
  assert.equal(own({}, { right: [{ text: 'תוכנית דיור.', from: [id(right)] }] }), text);
  assert.equal(own({ sourceId: 'haaretz' }), undefined);
  assert.equal(own({ excerpt: 'קצר מדי' }), undefined);
  assert.equal(own({ excerpt: `${text} הפוסט כותרת הופיע לראשונה ב- JDN .` }), text);
  assert.equal(own({ excerpt: `${text} עוד משפט שנחתך באמצע…` }), text);
  assert.equal(own({ excerpt: `${text} (בארץ)`, sourceId: 'kikar' }), text);
  // With two articles, a summary stays even when it rests on one of them.
  const two = [right, article({ url: 'https://x.example/2', excerpt: text })];
  const view = toView({ ...event, articles: two }, edit({ points: { right: [{ text: 'תוכנית דיור.', from: [id(two[1]!)] }] } }), approved);
  assert.equal(view.sides.right!.own, undefined);
});

test('an overtaken event leads to the last event that overtook it', () => {
  const [a, b, c] = [{ slug: 'a', overtakenBy: 'b' }, { slug: 'b', overtakenBy: 'c' }, { slug: 'c' }] as [{ slug: string; overtakenBy?: string }, { slug: string; overtakenBy?: string }, { slug: string; overtakenBy?: string }];
  assert.equal(laterOf(a, [a, b, c]), c);
  assert.equal(laterOf(c, [a, b, c]), undefined);
  assert.equal(laterOf(a, [a]), undefined);
  assert.equal(laterOf(a, [a, { slug: 'b', overtakenBy: 'a' }]), undefined);
});
