import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseDate } from '../src/dates.ts';
import { parseArabicAgo, parseFeed } from '../src/parse.ts';
import type { Source } from '../src/sources.ts';
import { clip, plainText } from '../src/text.ts';

const now = new Date('2026-12-28T12:00:00Z');
const rss: Source = { id: 'x', name: 'X', group: 'center', lang: 'he', kind: 'rss', urls: ['https://x.example/feed'] };
const item = (title: string, link: string, date: string, rest = '') =>
  `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate>${rest}</item>`;
const feed = (...items: string[]) => `<rss><channel><title>t</title>${items.join('')}</channel></rss>`;

test('reads local Jerusalem dates in winter and in summer', () => {
  assert.equal(parseDate('28/12/2026 - 14:00')?.toISOString(), '2026-12-28T12:00:00.000Z');
  assert.equal(parseDate('28/07/2026 - 14:00')?.toISOString(), '2026-07-28T11:00:00.000Z');
  assert.equal(parseDate('Mon, 28 Dec 2026 14:17:53 +0200')?.toISOString(), '2026-12-28T12:17:53.000Z');
  assert.equal(parseDate('soon'), null);
});

test('turns feed HTML into plain text', () => {
  assert.equal(plainText("&lt;img src='a'/&gt;&lt;br/&gt;צה&quot;ל &#1513;&#1500;&#1493;&#1501;"), 'צה"ל שלום');
  assert.equal(plainText('5 < 7 &amp; 3 > 2'), '5 < 7 & 3 > 2');
  assert.equal(clip('אחת שתיים שלוש', 11), 'אחת שתיים…');
});

test('reads an RSS item, with CDATA, one item, and tracking parameters', () => {
  const [a, ...rest] = parseFeed(
    feed(item('<![CDATA[כותרת]]>', 'https://x.example/a?utm_source=rss&amp;id=1', 'Mon, 28 Dec 2026 10:00:00 GMT',
      '<description><![CDATA[<p>תקציר</p>]]></description><category>פוליטיקה</category>')), rss, now);
  assert.equal(rest.length, 0);
  assert.deepEqual([a?.title, a?.excerpt, a?.url, a?.categories], ['כותרת', 'תקציר', 'https://x.example/a?id=1', ['פוליטיקה']]);
});

test('drops items without a date, from the future, or with a link that is not a web address', () => {
  const found = parseFeed(feed(
    item('a', 'https://x.example/a', ''),
    item('b', 'https://x.example/b', 'Tue, 29 Dec 2026 10:00:00 GMT'),
    item('c', 'javascript:alert(1)', 'Mon, 28 Dec 2026 10:00:00 GMT'),
  ), rss, now);
  assert.deepEqual(found, []);
});

test('repairs Arab48 links, which have no slash after the host', () => {
  const source: Source = { ...rss, lang: 'ar', baseUrl: 'https://www.arab48.com' };
  const [a] = parseFeed(feed(item('ع', 'http://www.arab48.comاقتصاد/خبر', '28/12/2026 - 13:00')), source, now);
  assert.equal(decodeURIComponent(a!.url), 'https://www.arab48.com/اقتصاد/خبر');
});

test('reads a news sitemap', () => {
  const body = `<urlset><url><loc>https://k.example/news/local/title/12</loc><news:news>
    <news:publication_date>2026-12-28T13:16:00+02:00</news:publication_date><news:title>عنوان</news:title></news:news></url></urlset>`;
  const [a] = parseFeed(body, { ...rss, kind: 'news-sitemap' }, now);
  assert.deepEqual([a?.title, a?.categories, a?.publishedAt], ['عنوان', ['news', 'local'], '2026-12-28T11:16:00.000Z']);
});

test('gives each Panet story its own intro and age', () => {
  const block = (id: number, title: string, ago: string) =>
    `<a href="whatsapp://send?text=${title}+ http://m.panet.co.il/story/${id}">s</a><div class="x time-ago">${ago}<i></i></div>`;
  const intro = '<a href="https://panet.com/story/2" class="story-intro">مقدمة</a>';
  const found = parseFeed(block(1, 'أول', 'منذ 41 دقيقة') + intro + block(2, 'ثان', 'منذ ساعتين'), { ...rss, kind: 'panet-home' }, now);
  assert.deepEqual(found.map((a) => [a.title, a.excerpt, a.publishedAt]), [
    ['أول', '', '2026-12-28T11:19:00.000Z'],
    ['ثان', 'مقدمة', '2026-12-28T10:00:00.000Z'],
  ]);
  assert.equal(parseArabicAgo('الآن', now), null);
});
