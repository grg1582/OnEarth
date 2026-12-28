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
}

export interface Summary {
  days: { day: string; readers: number }[];
  /** The newest first. */
  months: { month: string; readers: number; regular: number }[];
  events: { slug: string; title: string; opens: number }[];
}

/** A regular reader opened the site on this many days of the month. */
export const REGULAR_DAYS = 8;
export const CHART_DAYS = 30;
export const EVENT_DAYS = 7;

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

  #add({ day, monthDays, event }: Count): void {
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
    return {
      days: rows('SELECT day, readers FROM days WHERE day > ? ORDER BY day', daysBefore(day, CHART_DAYS)),
      months: rows('SELECT month, readers, regular FROM months ORDER BY month DESC LIMIT 12'),
      events: rows(`SELECT slug, title, SUM(opens) AS opens FROM opens JOIN titles USING (slug)
        WHERE day > ? GROUP BY slug ORDER BY SUM(opens) DESC, slug LIMIT 10`, daysBefore(day, EVENT_DAYS)),
    } as Summary;
  }
}
