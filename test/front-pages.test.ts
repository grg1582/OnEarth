import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FRONT_PAGES, parseFrontPage, storyKey } from '../src/front-pages.ts';

const page = (id: string) => FRONT_PAGES.find((p) => p.sourceId === id)!;

test('takes the stories with a picture, in the order of the page', () => {
  const found = parseFrontPage(`<script><a href="/news/article/no"><img></a></script>
    <a href="/news/article/strip">17:45 a new report</a>
    <a href="/news/article/main"><h1>The main &quot;story&quot;</h1><p>A longer text about it</p></a><a href="/news/article/main#autoplay"><img></a>
    <a href="/category/184"><img> A section</a><a href="https://ads.example/news/article/x"><img> An ad</a>
    <a href='/news/article/second?from=home'><img><b>The second</b> story</a><a href="/news/article/untitled"><img></a>`, page('ynet'));
  assert.deepEqual(found.map((s) => [s.place, storyKey(s.url), s.title]), [
    [1, 'ynet.co.il/news/article/main', 'The main "story"'], [2, 'ynet.co.il/news/article/second', 'The second story'],
  ]);
});

test('leaves out a strip of the newest reports, and sections that the site does not cover', () => {
  const found = parseFrontPage(`<astro-island uid="1" component-export="ScoopNews"><a href="/news/a-new-report">A new report</a></astro-island>
    <a href="/news/the-main-story">The main story</a><a href="/recipes/a-good-soup">A good soup</a>`, page('kikar'));
  assert.deepEqual(found.map((s) => s.title), ['The main story']);
  assert.deepEqual(parseFrontPage('<a href="/news/breaking-news/1"><img>x</a><a href="/news/world/2"><img>y</a>', page('walla')).map((s) => s.title), ['y']);
});

test('an address is the same with and without its extra parts', () => {
  assert.equal(storyKey('https://www.kipa.co.il/%D7%97/1-0/?utm=1#top'), storyKey('https://kipa.co.il/ח/1-0'));
});
