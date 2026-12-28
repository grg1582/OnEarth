import type { Article } from './article.ts';
import { parseFeed } from './parse.ts';
import type { Source } from './sources.ts';

const USER_AGENT = 'TmunaMlea/0.1 (RSS reader)';

export interface SourceResult {
  source: Source;
  articles: Article[];
  errors: string[];
}

async function fetchText(url: string, userAgent: string): Promise<string> {
  const res = await fetch(url, { headers: { 'user-agent': userAgent }, signal: AbortSignal.timeout(25_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Reads one outlet. A failure is reported in the result, so that one outlet cannot stop the others. */
export async function fetchSource(source: Source): Promise<SourceResult> {
  const errors: string[] = [];
  const byUrl = new Map<string, Article>();
  for (const url of source.urls) {
    try {
      const found = parseFeed(await fetchText(url, source.userAgent ?? USER_AGENT), source);
      if (found.length === 0) errors.push(`${url}: no articles found`);
      for (const a of found) byUrl.set(a.url, a);
    } catch (e) {
      errors.push(`${url}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { source, articles: [...byUrl.values()], errors };
}
