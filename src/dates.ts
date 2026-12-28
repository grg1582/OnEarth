const jerusalem = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Jerusalem', hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
});

function jerusalemOffsetMs(utcMs: number): number {
  const p = Object.fromEntries(jerusalem.formatToParts(utcMs).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - Math.floor(utcMs / 1000) * 1000;
}

/** Turns a wall-clock time in Jerusalem into a UTC timestamp. */
export function fromJerusalem(y: number, mo: number, d: number, h: number, mi: number): number {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const guess = wall - jerusalemOffsetMs(wall);
  return wall - jerusalemOffsetMs(guess);
}

/** Reads the date formats that the feeds use. Returns null when the text is not a date. */
export function parseDate(raw: string): Date | null {
  const s = raw.trim();
  const local = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s*-?\s*(\d{1,2}):(\d{2})/.exec(s);
  if (local) {
    const [, d, mo, y, h, mi] = local.map(Number);
    return new Date(fromJerusalem(y!, mo!, d!, h!, mi!));
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t);
}
