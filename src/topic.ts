import type { Article } from './article.ts';

/** Sections that the site leaves out: sport, celebrity news, lifestyle and the like. */
const EXCLUDED_PATH =
  /\/(sports?|celebs?|gossip|lifestyle|style|food|recipes?|travel|tourism|digital|tech|cars?|wheels|entertainment|culture|music|tv|viral|nature|gallery|judaism|hasidism|haredim-?style|horoscope|dating|family|food-and-wine)(\/|$)/i;

const EXCLUDED_CATEGORY =
  /ספורט|לייף ?סטייל|אופנה|בידור|תרבות|רכילות|סלבס|אוכל|מתכונ|תיירות|תיירים|רכב|דיגיטל|טלוויזיה|מוזיקה|בית ועיצוב|הורוסקופ|יהדות|חסידי|ברנז|رياض|فن|فنانين|شعر|سيارات|مطبخ|أبراج|موضة|منوعات|وفيات/;

export function isInScope(a: Pick<Article, 'url' | 'categories'>): boolean {
  let path = '';
  try {
    path = decodeURIComponent(new URL(a.url).pathname);
  } catch {
    return false;
  }
  // The last part of the path is the headline or a number, not a section.
  const sections = path.split('/').slice(0, -1).join('/') + '/';
  if (EXCLUDED_PATH.test(sections) || EXCLUDED_CATEGORY.test(sections)) return false;
  // The first categories are sections. Later ones are free tags, which can mislead.
  return !a.categories.slice(0, 2).some((c) => EXCLUDED_CATEGORY.test(c));
}
