export type Group = 'right' | 'center' | 'left' | 'haredi' | 'arab';

export const GROUP_NAMES: Record<Group, string> = {
  right: 'ימין',
  center: 'מרכז',
  left: 'שמאל',
  haredi: 'חרדי',
  arab: 'ערבי',
};

export interface Source {
  id: string;
  name: string;
  group: Group;
  lang: 'he' | 'ar';
  kind: 'rss' | 'news-sitemap' | 'panet-home';
  urls: string[];
  /** Used for links that the feed gives without a host. */
  baseUrl?: string;
  /** Overrides the default User-Agent. It must still name this project. */
  userAgent?: string;
}

/** Outlets that are collected and shown. The group is an editorial choice, not a measurement. */
export const SOURCES: Source[] = [
  {
    id: 'israelhayom', name: 'ישראל היום', group: 'right', lang: 'he', kind: 'rss',
    urls: ['https://www.israelhayom.co.il/rss'],
    // The site serves its feed only to clients that declare themselves as bots.
    userAgent: 'TmunaMleaBot/0.1 (RSS reader)',
  },
  { id: 'srugim', name: 'סרוגים', group: 'right', lang: 'he', kind: 'rss', urls: ['https://www.srugim.co.il/feed'] },
  { id: 'kipa', name: 'כיפה', group: 'right', lang: 'he', kind: 'rss', urls: ['https://www.kipa.co.il/feed'] },

  { id: 'ynet', name: 'ynet', group: 'center', lang: 'he', kind: 'rss', urls: ['https://www.ynet.co.il/Integration/StoryRss2.xml'] },
  {
    id: 'n12', name: 'N12', group: 'center', lang: 'he', kind: 'rss',
    urls: [
      'https://rcs.mako.co.il/rss/news-israel.xml',
      'https://rcs.mako.co.il/rss/news-military.xml',
      'https://rcs.mako.co.il/rss/news-money.xml',
    ],
  },
  { id: 'maariv', name: 'מעריב', group: 'center', lang: 'he', kind: 'rss', urls: ['https://www.maariv.co.il/Rss/RssChadashot'] },

  { id: 'haaretz', name: 'הארץ', group: 'left', lang: 'he', kind: 'rss', urls: ['https://www.haaretz.co.il/srv/htz---all-articles'] },
  { id: 'themarker', name: 'TheMarker', group: 'left', lang: 'he', kind: 'rss', urls: ['https://www.themarker.com/srv/tm-all-articles'] },
  { id: 'hamakom', name: 'המקום הכי חם בגיהנום', group: 'left', lang: 'he', kind: 'rss', urls: ['https://www.ha-makom.co.il/feed/'] },

  { id: 'kikar', name: 'כיכר השבת', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://www.kikar.co.il/feed'] },
  { id: 'jdn', name: 'JDN', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://www.jdn.co.il/feed/'] },
  { id: 'kolhai', name: 'קול חי', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://www.93fm.co.il/feed/'] },

  {
    id: 'arab48', name: 'ערב 48', group: 'arab', lang: 'ar', kind: 'rss',
    urls: ['https://www.arab48.com/rss'], baseUrl: 'https://www.arab48.com',
  },
  { id: 'panet', name: 'פאנט', group: 'arab', lang: 'ar', kind: 'panet-home', urls: ['https://panet.com/'] },
  { id: 'kularab', name: 'כל אל-ערב', group: 'arab', lang: 'ar', kind: 'news-sitemap', urls: ['https://kul-alarab.com/sitemap-news.xml'] },
];

/**
 * Outlets that refused automated reading when last checked.
 * `npm run check-sources` tries them again.
 */
export const WAITING: Source[] = [
  { id: 'now14', name: 'ערוץ 14', group: 'right', lang: 'he', kind: 'rss', urls: ['https://www.now14.co.il/feed/'] },
  { id: 'kan', name: 'כאן חדשות', group: 'center', lang: 'he', kind: 'rss', urls: ['https://www.kan.org.il/rss'] },
  { id: 'davar', name: 'דבר', group: 'left', lang: 'he', kind: 'rss', urls: ['https://www.davar1.co.il/feed/'] },
  { id: 'zman', name: 'זמן ישראל', group: 'left', lang: 'he', kind: 'rss', urls: ['https://www.zman.co.il/feed/'] },
  { id: 'bhol', name: 'בחדרי חרדים', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://www.bhol.co.il/rss'] },
  // Readable from some networks, but not from GitHub's.
  { id: 'haredim10', name: 'חרדים 10', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://www.ch10.co.il/feed/'] },
];
