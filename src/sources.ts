export type Group = 'right' | 'center' | 'left' | 'haredi' | 'arab';

export const GROUP_NAMES: Record<Group, string> = {
  right: 'ימין',
  center: 'מרכז',
  left: 'שמאל',
  haredi: 'חרדי',
  arab: 'ערבי',
};

/** A place in the coverage split, which is finer than the groups. Everywhere else, center-right is right and center-left is left. */
export type Slot = Group | 'center-right' | 'center-left';

export const SLOT_NAMES: Record<Slot, string> = { ...GROUP_NAMES, 'center-right': 'מרכז-ימין', 'center-left': 'מרכז-שמאל' };

export interface Source {
  id: string;
  name: string;
  /** The side of the outlet's articles in the summaries, the article list and the percentages. */
  group: Group;
  /** The outlet's column in the split, when that is not its group. */
  slot?: Slot;
  /**
   * Why the percentages leave this outlet out. Its articles are shown like the others.
   * 'focus': it does not follow the news around the clock, such as a site of investigations. 'economy': a business paper.
   */
  uncounted?: 'focus' | 'economy';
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
  {
    id: 'walla', name: 'וואלה', group: 'right', slot: 'center-right', lang: 'he', kind: 'rss',
    // Israel, world, economy, politics, breaking news and military.
    urls: [1, 2, 3, 9, 22, 2689].map((n) => `https://rss.walla.co.il/feed/${n}`),
  },

  {
    id: 'ynet', name: 'ynet', group: 'center', lang: 'he', kind: 'rss',
    // News, politics and economy.
    urls: [2, 185, 6].map((n) => `https://www.ynet.co.il/Integration/StoryRss${n}.xml`),
  },
  {
    id: 'n12', name: 'N12', group: 'center', lang: 'he', kind: 'rss',
    // Its politics section has no feed, so those articles are missing here.
    urls: ['israel', 'military', 'money', 'world', 'law'].map((s) => `https://rcs.mako.co.il/rss/news-${s}.xml`),
  },
  {
    id: 'maariv', name: 'מעריב', group: 'center', lang: 'he', kind: 'rss',
    urls: ['RssChadashot', 'RssFeedsPolitiMedini', 'RssFeedsKalkalaBaArez', 'RssFeedsZavaVeBetachon'].map((s) => `https://www.maariv.co.il/Rss/${s}`),
  },
  {
    id: 'globes', name: 'גלובס', group: 'center', uncounted: 'economy', lang: 'he', kind: 'rss',
    // The home page and law.
    urls: [2, 829].map((n) => `https://www.globes.co.il/webservice/rss/rssfeeder.asmx/FeederNode?iID=${n}`),
  },
  { id: 'calcalist', name: 'כלכליסט', group: 'center', uncounted: 'economy', lang: 'he', kind: 'rss', urls: ['https://www.calcalist.co.il/Integration/StoryRss2.xml'] },
  { id: 'i24', name: 'i24NEWS', group: 'center', lang: 'he', kind: 'rss', urls: ['https://www.i24news.tv/he/rss'] },

  { id: 'haaretz', name: 'הארץ', group: 'left', lang: 'he', kind: 'rss', urls: ['https://www.haaretz.co.il/srv/htz---all-articles'] },
  { id: 'themarker', name: 'TheMarker', group: 'left', slot: 'center-left', uncounted: 'economy', lang: 'he', kind: 'rss', urls: ['https://www.themarker.com/srv/tm-all-articles'] },
  { id: 'hamakom', name: 'המקום הכי חם בגיהנום', group: 'left', uncounted: 'focus', lang: 'he', kind: 'rss', urls: ['https://www.ha-makom.co.il/feed/'] },
  // The weekly of the Communist Party of Israel.
  { id: 'zoha', name: 'זו הדרך', group: 'left', uncounted: 'focus', lang: 'he', kind: 'rss', urls: ['https://zoha.org.il/feed/'] },

  { id: 'kikar', name: 'כיכר השבת', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://www.kikar.co.il/feed'] },
  { id: 'jdn', name: 'JDN', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://www.jdn.co.il/feed/'] },
  // The news site of Kol Hai radio, which moved to emess.co.il and is called Emess.
  { id: 'kolhai', name: 'אמס (קול חי)', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://www.93fm.co.il/feed/'] },
  // Carries the same articles as Behadrei Haredim, whose own site refuses automated reading.
  { id: 'kore', name: 'כל רגע', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://www.kore.co.il/feed'] },
  { id: 'hamechadesh', name: 'המחדש', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://hm-news.co.il/feed/'] },

  {
    id: 'arab48', name: 'ערב 48', group: 'arab', lang: 'ar', kind: 'rss',
    urls: ['https://www.arab48.com/rss'], baseUrl: 'https://www.arab48.com',
  },
  { id: 'panet', name: 'פאנט', group: 'arab', lang: 'ar', kind: 'panet-home', urls: ['https://panet.com/'] },
  { id: 'kularab', name: 'כל אל-ערב', group: 'arab', lang: 'ar', kind: 'news-sitemap', urls: ['https://kul-alarab.com/sitemap-news.xml'] },
  { id: 'ashams', name: 'א-שמס', group: 'arab', lang: 'ar', kind: 'rss', urls: ['https://www.ashams.com/rss'] },
  // The site asks robots to wait ten minutes between requests, so it is read once per run.
  { id: 'sonara', name: 'א-סנארה', group: 'arab', lang: 'ar', kind: 'rss', urls: ['https://www.sonara.net/feed'] },
];

/**
 * Outlets that cannot be read automatically: their sites refuse it, or have no feed. Their articles
 * appear only as a headline and a link, which come from a search engine and not from their sites,
 * so the summaries do not use them. `npm run check-sources` tries the feeds again.
 */
export const LINK_ONLY: Source[] = [
  { id: 'now14', name: 'ערוץ 14', group: 'right', lang: 'he', kind: 'rss', urls: ['https://www.c14.co.il/feed/'] },
  { id: 'inn', name: 'ערוץ 7', group: 'right', lang: 'he', kind: 'rss', urls: ['https://www.inn.co.il/rss.xml'] },
  { id: 'kan', name: 'כאן 11', group: 'center', lang: 'he', kind: 'rss', urls: ['https://www.kan.org.il/rss'] },
  { id: 'reshet13', name: 'חדשות 13', group: 'center', lang: 'he', kind: 'rss', urls: [] },
  { id: 'davar', name: 'דבר', group: 'left', lang: 'he', kind: 'rss', urls: ['https://www.davar1.co.il/feed/'] },
  { id: 'zman', name: 'זמן ישראל', group: 'left', slot: 'center-left', lang: 'he', kind: 'rss', urls: ['https://www.zman.co.il/feed/'] },
  { id: 'the7eye', name: 'העין השביעית', group: 'left', uncounted: 'focus', lang: 'he', kind: 'rss', urls: [] },
  { id: 'mekomit', name: 'שיחה מקומית', group: 'left', uncounted: 'focus', lang: 'he', kind: 'rss', urls: ['https://www.mekomit.co.il/feed/'] },
];

/**
 * Outlets from the most to the least visited in Israel, by the country ranks that Similarweb shows for
 * their sites (September to November 2026). i24NEWS has no rank for Israel, so its place is an estimate
 * from its visits. Radio stations are low because only the site counts.
 */
export const BY_POPULARITY: string[] = [
  'ynet', 'walla', 'maariv', 'now14', 'n12', 'kan', 'haaretz', 'israelhayom', 'globes', 'reshet13',
  'calcalist', 'inn', 'kikar', 'srugim', 'themarker', 'kipa', 'i24', 'kore', 'jdn', 'zman', 'panet',
  'kularab', 'hamechadesh', 'davar', 'arab48', 'hamakom', 'the7eye', 'mekomit', 'sonara', 'kolhai', 'zoha', 'ashams',
];

/** Outlets that are not shown yet. Haredim 10 is readable from some networks, but not from GitHub's. */
export const WAITING: Source[] = [
  { id: 'haredim10', name: 'חרדים 10', group: 'haredi', lang: 'he', kind: 'rss', urls: ['https://www.ch10.co.il/feed/'] },
];

/** Outlets that may be added by a link, and the sites their links must lead to. N12's politics section has no feed. */
export const LINK_HOSTS: Record<string, string[]> = {
  now14: ['c14.co.il', 'now14.co.il'],
  inn: ['inn.co.il'],
  kan: ['kan.org.il'],
  reshet13: ['13tv.co.il'],
  davar: ['davar1.co.il'],
  zman: ['zman.co.il'],
  the7eye: ['the7eye.org.il'],
  mekomit: ['mekomit.co.il'],
  n12: ['mako.co.il', 'n12.co.il'],
};
