import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit } from '../src/edit.ts';
import { mistakes, textId, textsOf, unread } from '../src/hebrew.ts';

const wrong = (text: string, part = 'right 1') => mistakes({ part, text }).length;

test('a title does not join its last part with a comma and "ו"', () => {
  assert.equal(wrong('אום אל-פחם: גבר נהרג בירי, והמשטרה חוקרת', 'title'), 1);
  assert.equal(wrong('אום אל-פחם: גבר נהרג בירי, המשטרה חוקרת', 'title'), 0);
  assert.equal(wrong('פיצוצים בטהרן, בקום ובאספהאן', 'title'), 0);
  // In a summary it is good Hebrew.
  assert.equal(wrong('גבר נהרג בירי, והמשטרה חוקרת.'), 0);
});

test('the patterns find mistakes and leave good Hebrew alone', () => {
  for (const text of ['במידה ויוחלט לתקוף', 'על מנת לתקוף', 'חשוב לציין שהוא הגיע', 'ב2027 יהיו בחירות', 'בCIA חושבים', 'הוא הגיע , ואז הלך', 'הוא  הגיע', 'הוא הגיע – ואז הלך', 'הוא אמר אמר שיגיע']) assert.equal(wrong(text), 1, text);
  for (const text of ['ב-7 באוקטובר', 'ב-CIA חושבים', 'היות שהוא הגיע', 'צה"ל תקף.', 'בשעה 12:30', 'יש לו 1,000 שקלים', 'שוב ושוב']) assert.equal(wrong(text), 0, text);
  assert.equal(wrong('انفجارات.. – ב2027', 'headline abc'), 0);
});

test('a text is read again only after it changed', () => {
  const edit = {
    title: 'כותרת', points: { right: [{ text: 'נקודה', from: [] }] }, hebrew: { a: 'תרגום', b: 'לא מוצג' },
    comparison: { overview: [{ text: 'סקירה', from: [] }], shared: { sides: [], text: 'משותף' }, differences: [{ subject: 'נושא', views: [{ sides: ['right'], text: 'דעה' }] }] },
  } as unknown as Edit;
  assert.deepEqual(textsOf(edit, ['a']).map(t => t.text), ['כותרת', 'נקודה', 'סקירה', 'משותף', 'נושא', 'דעה', 'תרגום']);
  edit.proofread = textsOf(edit, ['a']).map(t => textId(t.text));
  assert.deepEqual(unread(edit, ['a']), []);
  edit.title = 'כותרת אחרת';
  assert.deepEqual(unread(edit, ['a']).map(t => t.part), ['title']);
});
