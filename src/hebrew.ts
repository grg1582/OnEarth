import { createHash } from 'node:crypto';
import type { Edit } from './edit.ts';

/** One text of ours on the site, and where it stands. */
export interface OwnText {
  part: string;
  text: string;
}

/** Every text of an event that we wrote or translated. */
export function textsOf(edit: Edit, translated: Iterable<string> = Object.keys(edit.hebrew ?? {})): OwnText[] {
  const { overview = [], shared, differences = [] } = edit.comparison ?? {};
  return [
    { part: 'title', text: edit.title },
    ...Object.entries(edit.points).flatMap(([side, points]) => points.map(({ text }, i) => ({ part: `${side} ${i + 1}`, text }))),
    ...overview.map(({ text }, i) => ({ part: `overview ${i + 1}`, text })),
    ...shared ? [{ part: 'shared', text: shared.text }] : [],
    ...differences.flatMap(({ subject, views }, i) => [
      { part: `subject ${i + 1}`, text: subject }, ...views.map(v => ({ part: `subject ${i + 1}, ${v.sides.join(' and ')}`, text: v.text })),
    ]),
    ...edit.picture ? [{ part: 'picture', text: edit.picture.alt }] : [],
    ...[...translated].flatMap(id => edit.hebrew?.[id] ? [{ part: `headline ${id}`, text: edit.hebrew[id] }] : []),
  ];
}

/** How `proofread` names a text. A text that changes gets another name, so it has to be read again. */
export const textId = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 10);

/** The texts that nobody has proofread. */
export function unread(edit: Edit, translated?: Iterable<string>): OwnText[] {
  const read = new Set(edit.proofread);
  return textsOf(edit, translated).filter(({ text }) => !read.has(textId(text)));
}

/** Mistakes that a pattern can find. The others need a reader: see docs/hebrew.md. */
const MISTAKES: { pattern: RegExp; why: string; only?: 'title' }[] = [
  { only: 'title', pattern: /, ו(?=[א-ת]{2,} )[^,;:]*$/, why: 'a title does not join its last part with "ו" after a comma: "נהרג בירי, המשטרה חוקרת"' },
  { pattern: /(?<![א-ת])(?:במידה|היות) ו[א-ת]/, why: 'write "אם" or "כיוון ש"' },
  { pattern: /(?<![א-ת])על מנת(?![א-ת])/, why: 'write "כדי"' },
  { pattern: /(?<![א-ת])(?:חשוב|יש|ראוי) לציין(?![א-ת])/, why: 'leave it out, and say the thing itself' },
  { pattern: /(?<![א-ת"'])[בלמהוכש]{1,2}[\dA-Za-z]/, why: 'a hyphen is missing between the letter and the number or the Latin word: "ב-2027"' },
  { pattern: /\s[,.;:!?](?:\s|$)/, why: 'a space before a punctuation mark' },
  { pattern: / {2,}|,,|\.\.(?!\.)/, why: 'a space or a mark appears twice' },
  { pattern: /[–—]/, why: 'write a comma, a colon or a new sentence in place of the dash' },
  { pattern: /(?<![א-ת])([א-ת]{2,}) \1(?![א-ת])/, why: 'a word appears twice' },
];

/** What is wrong in a text, in the order of MISTAKES. A headline that we only translated keeps its outlet's punctuation. */
export function mistakes({ part, text }: OwnText): string[] {
  if (part.startsWith('headline')) return [];
  return MISTAKES.filter(m => (!m.only || m.only === part) && m.pattern.test(text)).map(m => m.why);
}
