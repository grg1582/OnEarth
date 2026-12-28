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
