import type { Group } from '../sources.ts';

/** One article card, as shown on an event page: a headline and a link. */
export interface Card {
  sourceId: string;
  url: string;
  /** In Hebrew. For an Arabic outlet this is a translation, and `translated` is true. */
  title: string;
  translated: boolean;
  /** Absent when the outlet cannot be read. */
  publishedAt?: string;
  /** The summary uses the headline of an article that cannot be read. */
  headlineUsed?: true;
}

export interface Side {
  /** What this side's outlets report, in their own terms. Empty when there is no approved summary. */
  points: string[];
  /** The outlet's own summary, word for word. It is shown instead of `points` when the side has only one article. */
  own?: { sourceId: string; url: string; text: string };
  cards: Card[];
}

/** What some of the sides report about one subject. */
export interface View {
  sides: Group[];
  text: string;
}

/** Compares the sides, from everything that the event's page shows. */
export interface Comparison {
  /** The whole picture: what the headlines and the summaries stress, and in which words. */
  overview: string[];
  /** What several summaries have in common. */
  shared?: View;
  differences: { subject: string; views: View[] }[];
}

/** The middle of a picture's subject, in percent from the left and from the top. */
export interface Focus { x: number; y: number }

/** A freely licensed picture of the subject, not of the event itself. */
export interface Picture {
  src: string;
  alt: string;
  author: string;
  license: string;
  licenseUrl: string;
  /** The page the picture comes from. */
  page: string;
  /** Where the subject is. Without it, the middle of the picture. */
  focus?: Focus;
  /** Only a part of the file is shown. */
  part?: boolean;
  /** The large cuts of the home page's first picture, made when the site is built. */
  lead?: { wide: string; tall: string };
}

/** What a list shows of an event. */
export interface Listed {
  slug: string;
  title: string;
  topic: string;
  updatedAt: string;
  picture?: Picture;
  share: Record<Group, number>;
  /** The groups with the largest share. */
  leaders: Group[];
  outlets: number;
}

/** An event that was on the home page. */
export interface Past extends Listed {
  /** When its page was last stored. */
  storedAt: string;
}

export interface EventView {
  /** ASCII, used in the page address. */
  slug: string;
  title: string;
  topic: string;
  updatedAt: string;
  picture?: Picture;
  comparison?: Comparison;
  /** A later event made this one out of date. Its page is kept, but it is not on the home page. */
  later?: { slug: string; title: string };
  /** The events that this one made out of date. */
  earlier?: { slug: string; title: string }[];
  /** A group with no coverage is absent. */
  sides: Partial<Record<Group, Side>>;
}
