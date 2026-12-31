// Keeps the counts: how many readers came, and how often each event was opened. Nothing in it says who.

interface Row { [column: string]: string | number | null }

/** The parts of a Durable Object's storage that are used here. */
export interface Storage {
  sql: { exec(query: string, ...values: (string | number)[]): { toArray(): Row[] } };
}

export interface Count {
  /** Such as "2026-12-31", in Israel. */
  day: string;
  /** On a reader's first page of the day: on how many days of this month, today included, the site was opened. */
  monthDays?: number;
  /** The event that was opened. */
  event?: { slug: string; title: string };
  /** The page that was opened, and the hour in Israel, from 0 to 23. */
  view?: { page: Page; hour: number };
  /** On a reader's first page of the day. `streak` is the number of days in a row, today included. */
  reader?: { device: Device; isNew: boolean; streak: number };
  /** Whose entry code the browser has. */
  code?: Code;
  /** The outlet whose article was opened from a link on the site. */
  outlet?: string;
}

export type Page = 'home' | 'event' | 'timeline' | 'archive' | 'about' | 'ratings';
export type Device = 'phone' | 'computer';
/** The code of the invited readers, or the one of the outlets that look at the site. */
export type Code = 'readers' | 'outlets';

export interface Summary {
  days: { day: string; readers: number; opens: number }[];
  /** The first day that has a count, or null. */
  since: string | null;
  /** The newest first. */
  months: { month: string; readers: number; regular: number }[];
  /** `today` is the part of `opens` from today. */
  events: { slug: string; title: string; opens: number; today: number }[];
  /** Readers of each day by their days in a row, from 2 to STREAK_DAYS, which also holds the longer ones. */
  streaks: { day: string; length: number; readers: number }[];
  /** Sums of the days of the chart, by kind ("page", "hour", "device", "reader", "code", "code-views", "out") and name. */
  parts: { kind: string; name: string; n: number }[];
  /** The first day that has parts, or null. They were added later than the other counts. */
  partsSince: string | null;
  /** The first day that was counted by entry code, or null. */
  codesSince: string | null;
  /** Clicks on links to articles, by day. The part "out" has them by outlet. */
  outs: { day: string; n: number }[];
  /** The first day that has such a click, or null. */
  outsSince: string | null;
}

/** A regular reader opened the site on this many days of the month. */
export const REGULAR_DAYS = 8;
export const CHART_DAYS = 30;
export const EVENT_DAYS = 7;
export const STREAK_DAYS = 7;

const daysBefore = (day: string, n: number) => new Date(Date.parse(day) - n * 86_400_000).toISOString().slice(0, 10);

export class Counter {
  readonly #sql: Storage['sql'];

  constructor(state: { storage: Storage }) {
    this.#sql = state.storage.sql;
    for (const table of [
      'days (day TEXT PRIMARY KEY, readers INTEGER NOT NULL)',
      'months (month TEXT PRIMARY KEY, readers INTEGER NOT NULL, regular INTEGER NOT NULL)',
      'titles (slug TEXT PRIMARY KEY, title TEXT NOT NULL)',
      'opens (day TEXT, slug TEXT, opens INTEGER NOT NULL, PRIMARY KEY (day, slug))',
      'parts (day TEXT, kind TEXT, name TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, kind, name)) WITHOUT ROWID',
    ]) this.#sql.exec(`CREATE TABLE IF NOT EXISTS ${table}`);
  }

  /** POST adds a Count. GET with `?day=` gives the Summary. */
  async fetch(request: Request): Promise<Response> {
    if (request.method === 'POST') {
      this.#add(await request.json() as Count);
      return new Response(null, { status: 204 });
    }
    return Response.json(this.#summary(new URL(request.url).searchParams.get('day')!));
  }

  #add({ day, monthDays, event, view, reader, code, outlet }: Count): void {
    // Each part is a sum of its own. They are never kept together, so that a visit cannot be put together from them.
    const parts = [
      ...view ? [['page', view.page], ['hour', String(view.hour)]] as const : [],
      ...reader ? [['device', reader.device], ['reader', reader.isNew ? 'new' : 'back']] as const : [],
      ...outlet ? [['out', outlet]] as const : [],
      ...code && reader ? [['code', code]] as const : [],
      ...code && view ? [['code-views', code]] as const : [],
      ...reader && reader.streak > 1 ? [['streak', String(Math.min(reader.streak, STREAK_DAYS))]] as const : [],
    ];
    for (const [kind, name] of parts) {
      this.#sql.exec('INSERT INTO parts VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1', day, kind, name);
    }
    if (monthDays) {
      this.#sql.exec('INSERT INTO days VALUES (?, 1) ON CONFLICT DO UPDATE SET readers = readers + 1', day);
      // Within a month a reader's number of days only grows, so each reader is new once and becomes regular once.
      this.#sql.exec(`INSERT INTO months VALUES (?, ?, ?)
        ON CONFLICT DO UPDATE SET readers = readers + excluded.readers, regular = regular + excluded.regular`,
      day.slice(0, 7), Number(monthDays === 1), Number(monthDays === REGULAR_DAYS));
    }
    if (event) {
      this.#sql.exec('INSERT INTO titles VALUES (?, ?) ON CONFLICT DO UPDATE SET title = excluded.title', event.slug, event.title);
      this.#sql.exec('INSERT INTO opens VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET opens = opens + 1', day, event.slug);
    }
  }

  #summary(day: string): Summary {
    const rows = (query: string, ...values: (string | number)[]) => this.#sql.exec(query, ...values).toArray() as unknown[];
    const first = (table: 'days' | 'parts') => (rows(`SELECT MIN(day) AS day FROM ${table}`)[0] as { day: string | null }).day;
    const start = daysBefore(day, CHART_DAYS);
    return {
      days: rows(`SELECT day, SUM(readers) AS readers, SUM(opens) AS opens FROM (
        SELECT day, readers, 0 AS opens FROM days WHERE day > ? UNION ALL SELECT day, 0, opens FROM opens WHERE day > ?
        ) GROUP BY day ORDER BY day`, start, start),
      since: first('days'),
      months: rows('SELECT month, readers, regular FROM months ORDER BY month DESC LIMIT 12'),
      events: rows(`SELECT slug, title, SUM(opens) AS opens, SUM(CASE WHEN day = ? THEN opens ELSE 0 END) AS today
        FROM opens JOIN titles USING (slug)
        WHERE day > ? GROUP BY slug ORDER BY SUM(opens) DESC, slug LIMIT 10`, day, daysBefore(day, EVENT_DAYS)),
      streaks: rows("SELECT day, CAST(name AS INTEGER) AS length, n AS readers FROM parts WHERE kind = 'streak' AND day > ? ORDER BY day, name", start),
      parts: rows("SELECT kind, name, SUM(n) AS n FROM parts WHERE kind <> 'streak' AND day > ? GROUP BY kind, name", start),
      partsSince: first('parts'),
      codesSince: (rows("SELECT MIN(day) AS day FROM parts WHERE kind = 'code-views'")[0] as { day: string | null }).day,
      outs: rows("SELECT day, SUM(n) AS n FROM parts WHERE kind = 'out' AND day > ? GROUP BY day ORDER BY day", start),
      outsSince: (rows("SELECT MIN(day) AS day FROM parts WHERE kind = 'out'")[0] as { day: string | null }).day,
    } as Summary;
  }
}
