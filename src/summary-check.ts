/** The longest run of words that a summary may share with an outlet's text. Names and set phrases need a few. */
const MAX_SHARED_WORDS = 4;

const words = (text: string): string[] =>
  text.replace(/["'״׳“”„‘’]/g, '').match(/\d+(?:[.,]\d+)*%?|\p{L}+/gu) ?? [];

/** The longest run of words, of more than MAX_SHARED_WORDS, that also appears in one of the sources. */
export function copiedWords(point: string, sources: string[]): string | undefined {
  const own = words(point);
  const texts = sources.map(s => ` ${words(s).join(' ')} `);
  for (let length = own.length; length > MAX_SHARED_WORDS; length--) {
    for (let i = 0; i + length <= own.length; i++) {
      const run = own.slice(i, i + length).join(' ');
      if (texts.some(t => t.includes(` ${run} `))) return run;
    }
  }
  return undefined;
}

/** A quotation, as opposed to the mark inside an abbreviation such as ארה"ב. */
export function hasQuotation(point: string): boolean {
  return /(^|[^\p{L}])["״“”„]|["״“”](?!\p{L})/u.test(point);
}
