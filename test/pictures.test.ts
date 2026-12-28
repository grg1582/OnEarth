import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import type { EventView } from '../src/site/model.ts';
import { cut, cutPictures } from '../src/site/pictures.ts';

const square = { width: 400, height: 400, subjectAt: 0.5, closest: 0.65 };

test('without a focus, the middle of the picture is shown as large as possible', () => {
  assert.deepEqual(cut(1920, 1280, square), { left: 320, top: 0, width: 1280, height: 1280 });
});

test('a subject away from the middle is in the middle of the cut', () => {
  const c = cut(1920, 1280, square, { x: 75, y: 50 });
  assert.equal(c.left + c.width / 2, 1440);
  assert.equal(c.top + c.height / 2, 640);
});

test('a cut stays inside the picture and does not come too close', () => {
  assert.deepEqual(cut(1000, 1000, square, { x: 100, y: 0 }), { left: 350, top: 0, width: 650, height: 650 });
});

test('a wide cut shows the whole width when it cannot bring the subject to the middle', () => {
  assert.equal(cut(1920, 1440, { width: 1448, height: 840, subjectAt: 0.38, closest: 0.8, orWhole: true }, { x: 80, y: 55 }).width, 1920);
});

test('the subject of the large picture is above the title', () => {
  const c = cut(1920, 1440, { width: 1448, height: 840, subjectAt: 0.38, closest: 0.8 }, { x: 50, y: 50 });
  assert.ok(Math.abs((720 - c.top) / c.height - 0.38) < 0.01);
});

test('only the first event gets large pictures, and a small file is not enlarged', async () => {
  const file = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#888' } }).jpeg().toBuffer();
  const event = (slug: string): EventView => ({
    slug, title: slug, topic: '', updatedAt: '2026-12-28T10:00:00.000Z', sides: {},
    picture: { src: `data:image/jpeg;base64,${file.toString('base64')}`, alt: '', author: '', license: '', licenseUrl: '', page: '' },
  });
  const saved = new Map<string, Buffer>();
  const shown = await cutPictures([event('a'), event('b')], (name, webp) => { saved.set(name, webp); return name; });
  assert.deepEqual([...saved.keys()].sort(), ['a-tall.webp', 'a-wide.webp', 'a.webp', 'b.webp']);
  assert.deepEqual(shown[0]!.picture!.lead, { wide: 'a-wide.webp', tall: 'a-tall.webp' });
  assert.equal(shown[1]!.picture!.lead, undefined);
  assert.equal((await sharp(saved.get('b.webp')!).metadata()).width, 200);
});
