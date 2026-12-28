import { createHash } from 'node:crypto';
import type { Group } from './sources.ts';

export interface Article {
  /** The article's address, which is also its key. */
  url: string;
  sourceId: string;
  group: Group;
  lang: 'he' | 'ar';
  title: string;
  /** The short text that the outlet publishes in its feed. Can be empty. */
  excerpt: string;
  categories: string[];
  publishedAt: string;
}

/** A short name for an article, for the editor to refer to it by. */
export function articleId(url: string): string {
  return createHash('sha256').update(url).digest('hex').slice(0, 7);
}
