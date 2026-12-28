import type { Group } from '../sources.ts';

/** One article card, as shown on an event page. */
export interface Card {
  sourceId: string;
  url: string;
  /** In Hebrew. For an Arabic outlet this is a translation, and `translated` is true. */
  title: string;
  intro: string;
  translated: boolean;
  /** Absent when only a headline and a link are known. */
  publishedAt?: string;
}

export interface Side {
  /** What this side's outlets report, in their own terms. Empty when there is no approved summary. */
  points: string[];
  cards: Card[];
}

/** A freely licensed picture of the subject, not of the event itself. */
export interface Picture {
  src: string;
  alt: string;
  author: string;
  license: string;
  licenseUrl: string;
  /** The page the picture comes from. */
  page: string;
}

export interface EventView {
  /** ASCII, used in the page address. */
  slug: string;
  title: string;
  topic: string;
  /** Facts that do not depend on one side's account. */
  facts: string;
  updatedAt: string;
  picture?: Picture;
  /** A group with no coverage is absent. */
  sides: Partial<Record<Group, Side>>;
}
