import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copiedWords, hasQuotation } from '../src/summary-check.ts';

test('a quotation is found, and an abbreviation is not one', () => {
  assert.ok(hasQuotation('השר אמר: "זאת טעות גדולה".'));
  assert.ok(hasQuotation('לדבריו זאת ״טעות״'));
  assert.ok(!hasQuotation('ארה"ב הודיעה שהמע"מ לא יעלה, כך לפי ח"כ מהאופוזיציה.'));
});

test('five words in a row from an outlet are copying, whatever the punctuation', () => {
  const source = 'ראשי הקואליציה החליטו לקדם תקציב לשנים 2027-2028 עד ערב פסח';
  assert.equal(copiedWords('אתמול ראשי הקואליציה החליטו "לקדם" תקציב דו-שנתי.', [source]), 'ראשי הקואליציה החליטו לקדם תקציב');
  assert.equal(copiedWords('הקואליציה מכוונת לתקציב לשנתיים, שיאושר עד ערב פסח.', [source]), undefined);
});

test('a number with a decimal point counts as one word', () => {
  assert.equal(copiedWords('זה יכניס כ-8.5 מיליארד שקל.', ['הצעד יכניס למדינה כ-8.5 מיליארד שקל בשנה']), undefined);
});
