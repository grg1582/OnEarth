import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closeness, level, taken } from '../src/closeness.ts';

const source = 'הממשלה אישרה אתמול את תקציב המדינה לשנת 2027 אחרי דיון של עשר שעות, למרות ההתנגדות של שר האוצר';

const long = `${source} וראשי הקואליציה`;

test('a copied sentence is too close', () => {
  const c = closeness('הממשלה אישרה אתמול את תקציב המדינה לשנת 2027', source);
  assert.equal(c.run, 8);
  assert.equal(level(c), 'high');
});

test('a few changed words and prefixes do not hide a copied sentence', () => {
  const c = closeness('הממשלה אישרה השבוע את התקציב לשנת 2027 אחרי דיון ארוך של עשר שעות', source);
  assert.ok(c.run < 7);
  assert.equal(level(c), 'high');
});

test('the same facts in other words are not close', () => {
  assert.equal(level(closeness('שר האוצר לא תמך בתקציב החדש, אבל הוא עבר בממשלה אחרי לילה של ויכוחים', source)), 'low');
});

test('a short text of names is not too close', () => {
  assert.notEqual(level(closeness('תקציב המדינה לשנת 2027', source)), 'high');
});

test('a whole summary is measured against one text', () => {
  assert.equal(taken(['הממשלה אישרה אתמול את', 'תקציב המדינה לשנת 2027', 'למרות ההתנגדות של שר האוצר'], long) > 0.6, true);
  assert.equal(taken(['התקציב עבר'], long), 0);
  assert.equal(taken([source], 'תקציב המדינה לשנת 2027'), 0);
});

test('a title that is almost an outlet\'s headline is too close, although it is short', () => {
  const headline = 'הנאשם ברצח הרב לא יעמוד לדין - אלא יאושפז בכפייה עד 25 שנה';
  assert.equal(level(closeness('הנאשם ברצח הרב לא יישפט, ויאושפז בכפייה עד 25 שנה', headline)), 'high');
  assert.equal(level(closeness('אשפוז בכפייה במקום משפט לנאשם ברצח הרב', headline)), 'low');
});
