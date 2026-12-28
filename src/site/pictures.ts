// Cuts the pictures for the places where the pages show them, so that the subject is in the middle and a phone
// does not load more than it shows.
import sharp from 'sharp';
import type { EventView, Focus } from './model.ts';

interface Shape {
  width: number;
  height: number;
  /** How far down the subject is, as a part of the height. */
  subjectAt: number;
  /** The smallest part of the largest possible cut to keep when moving closer brings the subject to the middle. */
  closest: number;
  /** When that is not close enough, show as much as possible instead. A wide cut then keeps what is on the other side. */
  orWhole?: boolean;
}

/** Enough for a sharp picture of 124 pixels on a phone with three dots to a pixel. */
const SMALL: Shape = { width: 400, height: 400, subjectAt: 0.5, closest: 0.65 };
/** The title covers the lower half of the large picture, so its subject is above the middle. style.css has the same number. */
const WIDE: Shape = { width: 1448, height: 840, subjectAt: 0.38, closest: 0.8, orWhole: true };
const TALL: Shape = { width: 1062, height: 1260, subjectAt: 0.38, closest: 0.8 };

const MIDDLE: Focus = { x: 50, y: 50 };
const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high);

/** The part of a picture to show. For a subject near an edge it gets smaller, as far as `closest` allows. */
export function cut(width: number, height: number, shape: Shape, { x, y }: Focus = MIDDLE): { left: number; top: number; width: number; height: number } {
  const largest = Math.min(width / shape.width, height / shape.height);
  const [px, py] = [width * x / 100, height * y / 100];
  const centred = Math.min(
    Math.min(px, width - px) * 2 / shape.width,
    py / (shape.height * shape.subjectAt),
    (height - py) / (shape.height * (1 - shape.subjectAt)),
  );
  const closest = largest * shape.closest;
  const scale = shape.orWhole && centred < closest ? largest : clamp(centred, closest, largest);
  const w = Math.min(width, Math.round(shape.width * scale));
  const h = Math.min(height, Math.round(shape.height * scale));
  return {
    left: Math.round(clamp(px - w / 2, 0, width - w)), top: Math.round(clamp(py - h * shape.subjectAt, 0, height - h)), width: w, height: h,
  };
}

async function draw(picture: Buffer, shape: Shape, focus?: Focus): Promise<Buffer> {
  const { width, height } = await sharp(picture).metadata();
  return sharp(picture).extract(cut(width, height, shape, focus))
    .resize({ width: shape.width, height: shape.height, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
}

/** The same events with pictures that are ready for the pages. `save` stores one and returns its address. */
export async function cutPictures(events: EventView[], save: (name: string, webp: Buffer) => string): Promise<EventView[]> {
  return Promise.all(events.map(async (e, i) => {
    if (!e.picture) return e;
    const { focus, src } = e.picture;
    const data = /^data:image\/[a-z]+;base64,(.+)$/.exec(src)?.[1];
    if (!data) throw new Error(`${e.slug}: the picture is not a data URL`);
    const whole = Buffer.from(data, 'base64');
    const small = save(`${e.slug}.webp`, await draw(whole, SMALL, focus));
    // Only the first event has a large picture.
    const lead = i === 0 && {
      wide: save(`${e.slug}-wide.webp`, await draw(whole, WIDE, focus)), tall: save(`${e.slug}-tall.webp`, await draw(whole, TALL, focus)),
    };
    return { ...e, picture: { ...e.picture, src: small, ...(lead && { lead }) } };
  }));
}
