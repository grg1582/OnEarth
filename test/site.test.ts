import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Card, EventView } from '../src/site/model.ts';
import { stylesheet } from '../src/site/assets.ts';
import { aboutPage, archivePage, eventPage, footer, home, listed, openingGroup, percentages, placeInTime, ratingsPage, timeline } from '../src/site/render.ts';
import { BY_POPULARITY, LINK_ONLY, SOURCES } from '../src/sources.ts';
import { hebrewDate, hebrewNumber, sunset } from '../src/site/today.js';

const card = (over: Partial<Card> = {}): Card => ({
  sourceId: 'ynet', url: 'https://example.com/a', title: 'כותרת', translated: false,
  publishedAt: '2026-12-28T10:00:00.000Z', ...over,
});
const event = (over: Partial<EventView> = {}): EventView => ({
  slug: 'a', title: 'אירוע', topic: 'כלכלה', updatedAt: '2026-12-28T10:00:00.000Z',
  sides: { center: { points: ['נקודה'], cards: [card()] }, left: { points: [], cards: [card({ sourceId: 'haaretz' })] } },
  ...over,
});
const href = (page: string) => `/${page}`;

test('a side with no coverage gets a disabled button and no panel', () => {
  const html = eventPage(event(), href);
  assert.equal(html.match(/role="tab"[^>]* disabled>/g)?.length, 3);
  assert.equal(html.match(/role="tabpanel"/g)?.length, 2);
  assert.ok(!html.includes('id="a-right"'));
});

test('exactly one side is open, and it has a summary when any side has one', () => {
  for (const slug of ['a', 'b', 'c', 'd']) {
    const e = event({ slug });
    assert.equal(openingGroup(e), 'center');
    const none = event({ slug, sides: { left: { points: [], cards: [card({ sourceId: 'haaretz' })] } } });
    assert.equal(openingGroup(none), 'left');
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
    sides: { center: { points: ['<img onerror=x>'], cards: [card({ title: '"><u>', url: 'javascript:alert(1)' })] } },
  });
  const html = eventPage(bad, href) + home([bad], href);
  assert.ok(!/<script|<img|<u>|javascript:/.test(html));
});

test('the split counts the part of each side\'s outlets, and equal parts get equal percentages', () => {
  assert.deepEqual(percentages([1, 3, 2, 3, 0]), [11, 33, 22, 33, 0]);
  assert.deepEqual(percentages([0, 0]), [0, 0]);
  const e = event({ sides: {
    center: { points: [], cards: [card(), card(), card({ sourceId: 'maariv' }), card({ sourceId: 'n12' })] },
    left: { points: [], cards: [card({ sourceId: 'haaretz' })] },
  } });
  const html = eventPage(e, href);
  // Three of the center's six counted outlets, however many articles, and one of the left's three.
  assert.ok(html.includes('הסיקור הרחב ביותר הוא מהמרכז, 60%'));
  assert.equal(html.match(/<li class="none">/g)?.length, 5);
  // In the list below the lead: the leading side's share, and the number of outlets.
  assert.ok(home([event(), e], href).includes('<span>60% מרכז</span>, 4 מקורות'));
  // A tie names every leading side.
  const tie = event({ sides: { right: { points: [], cards: [card({ sourceId: 'kipa' }), card({ sourceId: 'inn' })] }, left: { points: [], cards: [card({ sourceId: 'haaretz' })] } } });
  assert.ok(home([e, tie], href).includes('<span>50% ימין</span>, <span>50% שמאל</span>, 3 מקורות'));
  assert.ok(eventPage(tie, href).includes('הסיקור הרחב ביותר הוא מהימין ומהשמאל, במידה שווה'));
  // When one outlet of every side reports: 65 / 3 of six, of six and of three, 15 of five and 20 of five.
  const one = (sourceId: string) => ({ points: [], cards: [card({ sourceId })] });
  const all = eventPage(event({ sides: { right: one('kipa'), center: one('ynet'), left: one('haaretz'), haredi: one('kore'), arab: one('panet') } }), href);
  for (const text of ['ימין <b>17%</b>', 'מרכז <b>17%</b>', 'שמאל <b>34%</b>', 'חרדי <b>14%</b>', 'ערבי <b>19%</b>']) assert.ok(all.includes(text), text);
  // When all of the right's six outlets and all of the left's three report, the two are equal.
  const side = (...ids: string[]) => ({ points: [], cards: ids.map(sourceId => card({ sourceId })) });
  assert.ok(eventPage(event({ sides: { right: side('israelhayom', 'now14', 'walla', 'inn', 'srugim', 'kipa'), left: side('haaretz', 'davar', 'zman') } }), href).includes('מהימין ומהשמאל, במידה שווה'));
});

test('uncounted outlets are shown, and the percentages leave them out', () => {
  const side = (...ids: string[]) => ({ points: [], cards: ids.map(sourceId => card({ sourceId })) });
  const slow = ['hamakom', 'zoha', 'mekomit', 'the7eye', 'themarker'];
  const comparison = { overview: [], differences: [] };
  const html = eventPage(event({ comparison, sides: { right: side('kipa', 'inn'), center: side('calcalist'), left: side('haaretz', ...slow) } }), href);
  assert.ok(html.includes('הוא מהימין ומהשמאל, במידה שווה') && html.includes('<dt>שמאל</dt><dd>6</dd>') && html.includes('data-source="zoha"') && html.includes('לשאר הצדדים שסיקרו יש אותו חלק, 50%. הסיקור מהמרכז הוא רק'));
  const only = eventPage(event({ comparison, sides: { right: side('kipa'), center: side('ynet', 'n12'), left: side(...slow) } }), href);
  assert.ok(only.includes('והמצומצם ביותר מהימין (33%). הסיקור מהשמאל הוא רק מאתרים שלא נכללים באחוזים. לא נמצא סיקור'));
  assert.ok(!only.includes('>0%') && /<li class="c-left"><div><p>.*zoha|<li class="c-left"><div><p><(span|img)/.test(only));
  assert.ok(!/undefined|Infinity|NaN/.test(eventPage(event({ comparison, sides: { left: side(...slow) } }), href)));
  assert.ok(ratingsPage(href).includes('<p>המקום הכי חם בגיהנום, זו הדרך, העין השביעית ושיחה מקומית לא נכללים') && ratingsPage(href).includes('גלובס, כלכליסט ו-TheMarker לא נכללים'));
});

test('center-right and center-left are apart only in the split', () => {
  const cards = [card({ sourceId: 'walla' }), card({ sourceId: 'walla' }), card({ sourceId: 'kipa' })];
  const html = eventPage(event({ sides: { right: { points: ['נקודה'], cards }, left: { points: [], cards: [card({ sourceId: 'zman' })] } } }), href);
  assert.ok(html.includes('הסיקור הרחב ביותר הוא מהימין ומהשמאל, במידה שווה'));
  assert.ok(html.includes('title="מרכז-ימין">25%</span>') && html.includes('title="ימין">25%</span>') && html.includes('title="מרכז-שמאל">50%</span>'));
  assert.match(html, /data-show="right" aria-pressed="false">ימין <small>3</);
  assert.equal(html.match(/data-group="right" data-source="walla"/g)?.length, 2);
  assert.ok(!/data-(show|group)="center-/.test(html));
  assert.ok(!home([event(), event({ sides: { right: { points: [], cards } } })], href).includes('c-center-right'));
  assert.equal(html.match(/role="tab" /g)?.length, 5);
});

test('the coverage details count each outlet once', () => {
  const e = event({ sides: { center: { points: [], cards: [card(), card(), card({ sourceId: 'maariv' }), card({ sourceId: 'n12' })] } } });
  const html = eventPage(e, href);
  assert.ok(html.includes('<dt>סך כל מקורות החדשות</dt><dd>3</dd>'));
  assert.ok(html.includes('<dt>מרכז</dt><dd>3</dd>'));
  assert.ok(html.includes('<dt>ימין</dt><dd>0</dd>'));
  assert.ok(html.includes('<dt>פילוח הסיקור</dt><dd><span>100% מרכז</span></dd>'));
});

test('an article from an outlet that cannot be read is marked as left out of the summary', () => {
  const linked = card({ sourceId: 'now14', title: 'כותרת מהחיפוש', publishedAt: undefined });
  const html = eventPage(event({ sides: { right: { points: [], cards: [linked] }, center: { points: [], cards: [card()] } } }), href);
  assert.ok(html.includes('<strong>ערוץ 14</strong>'));
  assert.equal(html.match(/לא נכללה בסיכום/g)?.length, 1);
});

test('each side starts with its most popular outlet, an outlet repeats only after the others, and the full list takes the sides in turn', () => {
  const at = (hour: string) => `2026-12-28T${hour}:00:00.000Z`;
  const html = eventPage(event({ sides: {
    right: { points: [], cards: [
      card({ sourceId: 'kipa', publishedAt: at('12') }), card({ sourceId: 'israelhayom', publishedAt: at('08') }),
      card({ sourceId: 'israelhayom', title: 'חדשה', publishedAt: at('09') }), card({ sourceId: 'now14', publishedAt: undefined }),
    ] },
    center: { points: ['נקודה'], cards: [card({ sourceId: 'maariv', publishedAt: at('13') }), card({ sourceId: 'ynet' })] },
  } }), href);
  const order = [...html.matchAll(/<li data-group="([^"]+)" data-source="([^"]+)"/g)];
  assert.deepEqual(order.filter(m => m[1] === 'right').map(m => m[2]), ['now14', 'israelhayom', 'kipa', 'israelhayom']);
  assert.deepEqual(order.slice(0, 4).map(m => m[2]), ['ynet', 'now14', 'maariv', 'israelhayom']);
  assert.ok(html.indexOf('<h3>חדשה</h3>') < html.lastIndexOf('data-source="israelhayom"'), 'newest first within an outlet');
});

test('every outlet has one place in the popularity order', () => {
  assert.deepEqual([...BY_POPULARITY].sort(), [...SOURCES, ...LINK_ONLY].map(s => s.id).sort());
});

test('a picture is always shown with its author and licence', () => {
  const picture = { src: '/p.jpg', alt: 'נמל', author: 'Dana', license: 'CC BY 4.0', licenseUrl: 'https://example.com/l', page: 'https://example.com/p' };
  const html = home([event({ picture }), event({ picture })], href);
  assert.equal(html.match(/<img /g)?.length, 2);
  assert.equal(html.match(/Dana, Wikimedia Commons/g)?.length, 3);
  assert.ok(!home([event(), event()], href).includes('<img'));
});

test('under each summary stands who wrote it: AI, or the outlet itself', () => {
  const html = eventPage(event(), href);
  assert.match(html, /<li>נקודה<\/li><\/ul><p class="signed">.*? AI<\/p>/);
  // The other side has no summary.
  assert.ok(html.includes('<p class="signed"></p>'));
  const own = { sourceId: 'kikar', url: 'https://example.com/k', text: 'תקציר <של> האתר' };
  const quoted = eventPage(event({ sides: { haredi: { points: ['נקודה'], own, cards: [card({ sourceId: 'kikar' })] } } }), href);
  assert.match(quoted, /<p data-quote>תקציר &#60;של&#62; האתר<\/p><p class="signed"><a href="https:\/\/example.com\/k" data-out="kikar">סוכם ע"י כיכר השבת<\/a><\/p>/);
  assert.ok(!quoted.includes('נקודה') && !quoted.includes('בינה מלאכותית'));
});

test('the end of an event page says that the summaries were written by AI, when there are any', () => {
  assert.equal(eventPage(event(), href).match(/נכתבו בבינה מלאכותית/g)?.length, 1);
  assert.ok(!eventPage(event({ sides: { left: { points: [], cards: [card({ sourceId: 'haaretz' })] } } }), href).includes('בינה מלאכותית'));
});

test('the article tabs show how many articles each side has', () => {
  const html = eventPage(event(), href);
  assert.match(html, /data-show="center" aria-pressed="false">מרכז <small>1</);
  assert.match(html, /data-show="right" aria-pressed="false" disabled>ימין <small>0</);
});

test('every page links to the About page, which shows the contact address', () => {
  assert.ok(footer(href).includes('href="/about"'));
  const html = aboutPage(href, 'desk@example.com');
  assert.ok(html.includes('<a href="mailto:desk@example.com" dir="ltr">desk@example.com</a>'));
  assert.ok(html.includes('href="/ratings"'));
});

test('Hebrew dates use letters and change at sunset', () => {
  assert.deepEqual([1, 15, 16, 20, 30, 787].map(hebrewNumber), ["א'", 'ט"ו', 'ט"ז', "כ'", "ל'", 'תשפ"ז']);
  // Jerusalem: sunset on 28 December 2026 is at about 16:43 local time.
  const minutes = (sunset(new Date('2026-12-28T10:00:00Z'), 31.77, 35.21).getTime() - Date.parse('2026-12-28T14:43:00Z')) / 6e4;
  assert.ok(Math.abs(minutes) < 5, `off by ${minutes} minutes`);
  assert.equal(hebrewDate(new Date('2026-12-28T10:00:00Z'), 31.77, 35.21), 'י"ח בטבת תשפ"ז');
  assert.equal(hebrewDate(new Date('2026-12-28T16:00:00Z'), 31.77, 35.21), 'י"ט בטבת תשפ"ז');
  assert.equal(hebrewDate(new Date('2026-12-28T23:00:00Z'), 31.77, 35.21), 'י"ט בטבת תשפ"ז');
});

test('the dark colours are the same by choice and by device', async () => {
  const lists = [...(await stylesheet()).matchAll(/color-scheme: dark;[^}]+/g)].map(m => m[0].trim());
  assert.equal(lists.length, 2);
  assert.equal(lists[0], lists[1]);
});

test('the events and the pages of explanations have a link back', () => {
  for (const html of [eventPage(event(), href), ratingsPage(href), aboutPage(href, 'desk@example.com')]) assert.match(html, /<a class="back" href="\/home">.*?חזרה לעמוד הראשי</);
});

test('an event stands on the timeline when its third outlet reported on it', () => {
  const at = (...times: [string, string?][]) => placeInTime(event({ sides: { center: { points: [], cards: times.map(([sourceId, publishedAt]) => card({ sourceId, publishedAt })) } } }));
  const today = (hour: string) => `2026-12-28T${hour}:00.000Z`;
  assert.deepEqual(at(['maariv', today('11:00')], ['ynet', today('08:00')], ['ynet', today('09:00')], ['n12', today('10:00')]), { at: today('11:00') });
  // The day changes in Israel at 22:00 UTC. The second day has three outlets of its own.
  const before = '2026-12-27T21:59:00.000Z';
  assert.deepEqual(at(['ynet', before], ['n12', before], ['i24', before], ['ynet', today('08:00')], ['n12', today('09:00')], ['i24', today('10:00')]), { at: today('10:00'), since: before });
  assert.deepEqual(at(['ynet', before], ['n12', before], ['i24', before], ['ynet', today('08:00')]), { at: before });
  assert.deepEqual(at(['ynet', today('08:00')], ['c14']), { at: today('08:00') });
  assert.equal(at(['c14']), undefined);
});

test('the timeline has the newest event first, under the date of its day', () => {
  const on = (slug: string, publishedAt: string) => event({ slug, sides: { center: { points: [], cards: [card({ publishedAt })] } } });
  const html = timeline([on('old', '2026-12-27T10:00:00.000Z'), on('new', '2026-12-28T10:05:00.000Z')], href);
  assert.match(html, /<h2>יום שני, 28 בדצמבר<\/h2>[\s\S]*12:05[\s\S]*href="\/new"[\s\S]*<h2>יום ראשון, 27 בדצמבר<\/h2>[\s\S]*href="\/old"/);
});

test('a list has a button for each of its topics, and none when there is only one', () => {
  const html = home([event(), event({ slug: 'b', topic: 'ביטחון וחוץ' }), event({ slug: 'c', topic: 'ביטחון' })], href);
  assert.deepEqual([...html.matchAll(/data-show-topic="([^"]*)"/g)].map(m => m[1]), ['', 'ביטחון', 'כלכלה']);
  assert.deepEqual([...html.matchAll(/<li[^>]* data-topic="([^"]*)"/g)].map(m => m[1]), ['כלכלה', 'ביטחון', 'ביטחון']);
  assert.ok(!home([event(), event({ slug: 'b' })], href).includes('data-show-topic'));
});

test('the archive goes by days, newest first, and leads back to the home page', () => {
  const past = (slug: string, updatedAt: string) => ({ ...listed(event({ slug, updatedAt })), storedAt: updatedAt });
  const html = archivePage([past('a', '2026-12-26T10:00:00.000Z'), past('b', '2026-12-28T08:00:00.000Z'), past('c', '2026-12-28T22:30:00.000Z')], href);
  assert.deepEqual([...html.matchAll(/<h2>([^<]+)|href="\/([abc])"/g)].map(m => m[1] ?? m[2]), ['יום שלישי, 29 בדצמבר', 'c', 'יום שני, 28 בדצמבר', 'b', 'יום שבת, 26 בדצמבר', 'a']);
  assert.match(html, /<a class="back" href="\/home">.*?חזרה לעמוד הראשי</);
});

test('the comparison is a tab of its own, and keeps one order of the sides', () => {
  assert.ok(!eventPage(event(), href).includes('השוואת הטיות'));
  const differences = [{ subject: 'הסיבה', views: [{ sides: ['left' as const], text: 'ב' }, { sides: ['arab' as const, 'right' as const], text: '<u>' }] }];
  const html = eventPage(event({ comparison: { overview: ['נקודה ראשונה'], differences } }), href);
  assert.equal(html.match(/role="tabpanel"/g)?.length, 3);
  assert.match(html, /aria-controls="a-all" aria-selected="false"[^>]*>השוואת הטיות/);
  const panel = html.slice(html.indexOf('id="a-all"'), html.indexOf('data-report'));
  assert.deepEqual([...panel.matchAll(/class="side c-(\w+)"/g)].map(m => m[1]), ['right', 'arab', 'left']);
  assert.ok(panel.includes('נקודה ראשונה') && !panel.includes('<u>'));
  assert.ok(panel.includes('נמצאו 2 כתבות מ-2 אתרים. הסיקור הרחב ביותר הוא מהשמאל (67%), והמצומצם ביותר מהמרכז (33%). לא נמצא סיקור מהימין, מהמגזר החרדי ומהחברה הערבית.'));
});
