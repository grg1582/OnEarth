import type { Article } from './article.ts';

/** Outlets that approved in writing that their own short text is shown. Every other side keeps the site's summary. */
export const APPROVED: ReadonlySet<string> = new Set<string>();

/** Less than this is not a summary. */
const MIN_LENGTH = 40;

/**
 * An outlet's own summary of its article: the short text from its feed, word for word. Only what the feed adds
 * around it is left out, and a sentence that was cut in the middle. Undefined when there is nothing to show.
 */
export function ownSummary(a: Article, approved = APPROVED): string | undefined {
  // The text of an Arabic article would be a translation, and no longer the outlet's words.
  if (a.lang !== 'he' || !approved.has(a.sourceId)) return undefined;
  let text = a.excerpt.replace(/\s+/g, ' ').replace(/\s*הפוסט .*$/, '').trim();
  if (a.sourceId === 'kikar') text = text.replace(/\s*\([^()]{2,25}\)$/, '');
  if (/(…|\.{3}|\[…\])$/.test(text)) {
    const whole = text.match(/^.*[^.\s][.!?]["״]?(?=\s)/)?.[0];
    text = whole ?? text.replace(/\s*(\[…\]|\.{3})$/, '…');
  }
  return text.length >= MIN_LENGTH && text !== a.title ? text : undefined;
}
