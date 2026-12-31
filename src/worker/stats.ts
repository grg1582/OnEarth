import { CHART_DAYS, EVENT_DAYS, REGULAR_DAYS, STREAK_DAYS, type Code, type Device, type Page, type Summary } from './counter.ts';
import { LINK_ONLY, SOURCES } from '../sources.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', ...options });
  return (day: string) => f.format(new Date(day));
};
const shortDay = format({ day: 'numeric', month: 'numeric' });
const longDay = format({ weekday: 'long', day: 'numeric', month: 'long' });
const monthName = format({ month: 'long' });
const monthYear = format({ month: 'long', year: 'numeric' });
const reportTime = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const count = (n: number, one: string, many: string) => (n === 1 ? one : `${n.toLocaleString('he-IL')} ${many}`);
const PAGE_NAMES: Record<Page, string> = {
  home: 'עמוד הבית', event: 'עמודי אירועים', timeline: 'ציר זמן', archive: 'ארכיון', about: 'אודות', ratings: 'המקורות שלנו',
};
const DEVICE_NAMES: Record<Device, string> = { phone: 'טלפון', computer: 'מחשב' };
const CODE_NAMES: Record<Code, string> = { readers: 'הקוד של החברים', outlets: 'הקוד של אתרי החדשות' };
const READER_NAMES = { new: 'חדשים', back: 'חוזרים' };
const opened = (n: number) => (n ? count(n, 'פתיחה אחת', 'פתיחות') : 'אין פתיחות');
const entries = (n: number) => (n ? count(n, 'כניסה אחת', 'כניסות') : 'אין כניסות');
const decimal = (n: number) => n.toLocaleString('he-IL', { maximumFractionDigits: 1 });

/** Columns, each with a label that shows on hover and focus. */
const columns = (bars: { name: string; label: string; n: number }[]) => {
  const most = Math.max(1, ...bars.map(b => b.n));
  return `<ol class="chart">${bars.map(b => `<li tabindex="0" aria-label="${b.name}: ${b.label}"><i style="height:${(b.n * 100) / most}%"></i><span><bdi>${b.name}</bdi>: ${b.label}</span></li>`).join('')}</ol>`;
};
/** Lines with a bar each. The names are HTML. */
const lines = (bars: { name: string; label: string; n: number }[]) => {
  const most = Math.max(1, ...bars.map(b => b.n));
  return `<ol class="opened">${bars.map(b => `<li>${b.name}
<div><p><i style="width:${(b.n * 100) / most}%"></i></p><span>${b.label}</span></div></li>`).join('')}</ol>`;
};

const readers = (n: number) => (n ? count(n, 'קורא אחד', 'קוראים') : 'אין קוראים');

export interface Report {
  at: string;
  slug: string;
  text: string;
  /** The event's title, while its page is stored. */
  title?: string;
  /** What the check of the report found, once it was checked. */
  found?: string;
}
export interface Reports { total: number; waiting: number; newest: Report[] }

/** A message about rights, with what was done about it. */
export interface Claim { at: string; name: string; owner: string; email: string; link: string; text: string; found?: string }

/** Everything in the messages is shown as text only. */
function claimList(claims: Claim[] | undefined): string {
  if (!claims) return '<p>אי אפשר לקרוא את הפניות כרגע. כדאי לרענן את העמוד בעוד דקה.</p>';
  if (!claims.length) return '<p>עוד לא נשלחו פניות.</p>';
  return `<ol class="reports">${claims.map(c => `<li><p class="meta">${reportTime.format(new Date(c.at))}, <bdi>${esc(c.owner)}</bdi></p>
<p><bdi>${esc(c.name)}</bdi>, <bdi>${esc(c.email)}</bdi></p>
<p class="said" dir="auto">${esc(c.link)}</p>
<p class="said" dir="auto">${esc(c.text)}</p>
<p class="meta">${c.found === undefined ? 'ממתין לטיפול' : `טופל. <bdi>${esc(c.found)}</bdi>`}</p></li>`).join('')}</ol>`;
}

/** Readers' reports of mistakes. Everything in them is shown as text only. */
function reportList(reports: Reports | undefined): string {
  if (!reports) return '<p>אי אפשר לקרוא את הדיווחים כרגע. כדאי לרענן את העמוד בעוד דקה.</p>';
  if (!reports.total) return '<p>עוד לא נשלחו דיווחים.</p>';
  const { total, waiting, newest } = reports;
  return `<p class="meta">${count(total, 'דיווח אחד', 'דיווחים')} מהקוראים, ${waiting ? `${waiting === total ? 'כולם ממתינים' : count(waiting, 'אחד ממתין', 'ממתינים')} לבדיקה` : 'וכולם נבדקו'}.${total > newest.length ? ` כאן מופיעים ${newest.length.toLocaleString('he-IL')} האחרונים.` : ''}</p>
<ol class="reports">${newest.map(r => `<li><p class="meta">${reportTime.format(new Date(r.at))}, ${r.title ? `<a href="/e/${esc(r.slug)}">${esc(r.title)}</a>` : `<bdi>${esc(r.slug)}</bdi> (העמוד כבר לא באתר)`}</p>
<p class="said" dir="auto">${esc(r.text)}</p>
<p class="meta">${r.found === undefined ? 'ממתין לבדיקה' : `נבדק. <bdi>${esc(r.found)}</bdi>`}</p></li>`).join('')}</ol>`;
}

/** The private page with the site's own counts, for `day` and the time before it. */
export function statsBody(summary: Summary, day: string, reports?: Reports, claims?: Claim[]): string {
  const outs = new Map(summary.outs.map(o => [o.day, o.n]));
  const byDay = new Map(summary.days.map(d => [d.day, d]));
  const before = (n: number) => new Date(Date.parse(day) - n * 86_400_000).toISOString().slice(0, 10);
  const stayed = (at: string, from = 2, to = STREAK_DAYS) =>
    summary.streaks.filter(s => s.day === at && s.length >= from && s.length <= to).reduce((n, s) => n + s.readers, 0);
  const days = Array.from({ length: CHART_DAYS }, (_, i) => {
    const at = before(CHART_DAYS - 1 - i);
    return { day: at, readers: byDay.get(at)?.readers ?? 0, opens: byDay.get(at)?.opens ?? 0, stayed: stayed(at), outs: outs.get(at) ?? 0 };
  });
  const today = days.at(-1)!;
  const yesterday = days.at(-2)!;
  const month = summary.months.find(m => m.month === day.slice(0, 7)) ?? { month: day.slice(0, 7), readers: 0, regular: 0 };
  const tile = (name: string, value: string | number, note = '') =>
    `<div><dt>${name}</dt><dd>${value.toLocaleString('he-IL')}</dd>${note && `<dd class="meta">${note}</dd>`}</div>`;
  const sum = (list: typeof days, of: 'readers' | 'opens') => list.reduce((n, d) => n + d[of], 0);

  // Today is not over, so the averages are of the full days before it, from the first day that was counted.
  const { since } = summary;
  const full = days.filter(d => since && d.day >= since && d.day >= before(7) && d.day < day);
  const average = full.length ? sum(full, 'readers') / full.length : 0;
  const earlier = since && since <= before(14) ? sum(days.filter(d => d.day >= before(14) && d.day < before(7)), 'readers') / 7 : undefined;
  // "3 of yesterday's 8". The first day with streaks was not counted from its start.
  const ofBefore = (i: number) => {
    const { stayed: n } = days[i]!;
    const all = days[i - 1]?.readers ?? 0;
    return `${n.toLocaleString('he-IL')}${all >= n && all ? ` מתוך ${all.toLocaleString('he-IL')} (${Math.round((n * 100) / all)}%)` : ''}`;
  };
  const week = days.slice(-7);
  const weekReaders = sum(week, 'readers');

  const part = (kind: string) => new Map(summary.parts.filter(p => p.kind === kind).map(p => [p.name, p.n]));
  const views = part('page');
  const hours = part('hour');
  const shares = (kind: string, names: Record<string, string>) => {
    const found = part(kind);
    const total = Math.max(1, [...found.values()].reduce((a, b) => a + b, 0));
    return lines(Object.entries(names).map(([key, name]) => {
      const n = found.get(key) ?? 0;
      return { name, n, label: `${n.toLocaleString('he-IL')} (${Math.round((n * 100) / total)}%)` };
    }));
  };
  // From the most entries to the least, and then the names of the outlets without any.
  const outlets = () => {
    const found = part('out');
    const total = Math.max(1, [...found.values()].reduce((a, b) => a + b, 0));
    const all = [...SOURCES, ...LINK_ONLY].map(s => ({ name: esc(s.name), n: found.get(s.id) ?? 0 })).sort((a, b) => b.n - a.n);
    const without = all.filter(o => !o.n).map(o => `<bdi>${o.name}</bdi>`);
    return lines(all.filter(o => o.n).map(o => ({ ...o, label: `${entries(o.n)} (${Math.round((o.n * 100) / total)}%)` })))
      + (without.length ? `<p class="meta">בלי כניסות: ${without.join(', ')}</p>` : '');
  };
  const byCode = (kind: string, label: (n: number) => string) => {
    const found = part(kind);
    const total = Math.max(1, [...found.values()].reduce((a, b) => a + b, 0));
    return lines(Object.entries(CODE_NAMES).map(([key, name]) => {
      const n = found.get(key) ?? 0;
      return { name, n, label: n ? `${label(n)} (${Math.round((n * 100) / total)}%)` : label(n) };
    }));
  };
  const axis = (from: string, to: string) => `<p class="axis meta"><span>${from}</span><span>${to}</span></p>`;
  const chart = (of: 'readers' | 'opens' | 'outs', label: (n: number) => string) => `<p class="meta">${CHART_DAYS} הימים האחרונים. הקו העליון הוא ${label(Math.max(1, ...days.map(d => d[of])))}.</p>
${columns(days.map(d => ({ name: longDay(d.day), n: d[of], label: label(d[of]) })))}
${axis(shortDay(days[0]!.day), 'היום')}`;

  return `<p class="meta">${longDay(day)}${since ? `. הספירה התחילה ב${longDay(since)}` : ''}</p>
<dl class="tiles">${tile('קוראים היום', today.readers, `אתמול: ${yesterday.readers.toLocaleString('he-IL')}`)}
${tile('קוראים ביום, בממוצע', full.length ? decimal(average) : '-', full.length ? `${full.length === 1 ? 'לפי אתמול' : `${full.length} הימים שלפני היום`}${earlier === undefined ? '' : `. בשבוע שלפני כן: ${decimal(earlier)}`}` : 'יוצג אחרי יום מלא אחד')}
${tile(`קוראים שונים ב${monthName(month.month)}`, month.readers)}
${tile('מתוכם קוראים קבועים', month.regular, `נכנסו לפחות ב-${REGULAR_DAYS} ימים שונים בחודש`)}
${tile('נכנסו גם אתמול וגם היום', summary.partsSince ? today.stayed : '-', summary.partsSince ? `קוראים של אתמול שחזרו היום: ${ofBefore(days.length - 1)}` : 'יוצג אחרי הכניסה הבאה של קורא')}
${tile('פתיחות של אירועים היום', today.opens, `אתמול: ${yesterday.opens.toLocaleString('he-IL')}`)}
${tile('כניסות לכתבות היום', summary.outsSince ? today.outs : '-', summary.outsSince ? `אתמול: ${summary.outsSince < day ? yesterday.outs.toLocaleString('he-IL') : 'עוד לא נספר'}` : 'יוצג אחרי הכניסה הראשונה')}
${tile('אירועים לקורא ביום', weekReaders ? decimal(sum(week, 'opens') / weekReaders) : '-', 'ממוצע של 7 הימים האחרונים')}
${tile('פניות על זכויות שממתינות', claims?.filter(c => c.found === undefined).length ?? '-')}
${tile('דיווחים שממתינים לבדיקה', reports?.waiting ?? '-', reports ? `מתוך ${reports.total.toLocaleString('he-IL')} שנשלחו` : '')}</dl>

<h2>קוראים בכל יום</h2>
${chart('readers', readers)}

${summary.partsSince ? `<h2>קוראים שחזרו יום אחרי יום</h2>
<p class="meta">כמה קוראים נכנסו באותו יום וגם ביום שלפניו. נספר מ${longDay(summary.partsSince)}, והיום הזה חלקי. הקו העליון הוא ${readers(Math.max(1, ...days.map(d => d.stayed)))}.</p>
${columns(days.map((d, i) => ({ name: longDay(d.day), n: d.stayed, label: ofBefore(i) })))}
${axis(shortDay(days[0]!.day), 'היום')}
<h3>כמה ימים ברצף, מבין הקוראים של היום</h3>
${lines([['יומיים', 2, 2], [`3 עד ${STREAK_DAYS - 1} ימים`, 3, STREAK_DAYS - 1], [`${STREAK_DAYS} ימים או יותר`, STREAK_DAYS, STREAK_DAYS]].map(([name, from, to]) => {
    const n = stayed(day, from as number, to as number);
    return { name: name as string, n, label: readers(n) };
  }))}` : ''}

<h2>כניסות לפי קוד</h2>
${summary.codesSince ? `<p class="meta">${CHART_DAYS} הימים האחרונים. נספר מ${longDay(summary.codesSince)}, והיום הזה חלקי.</p>
<h3>קוראים</h3>
<p class="meta">כל קורא נספר פעם אחת ביום</p>
${byCode('code', readers)}
<h3>פתיחות של עמודים</h3>
${byCode('code-views', opened)}` : '<p>יוצג אחרי הכניסה הבאה של קורא.</p>'}

<h2>פתיחות של אירועים בכל יום</h2>
${chart('opens', opened)}
<details><summary>הנתונים לפי יום בטבלה</summary><table><tr><th>יום</th><th>קוראים</th><th>גם ביום שלפני</th><th>פתיחות</th></tr>
${days.filter(d => d.readers || d.opens).reverse().map(d => `<tr><td>${longDay(d.day)}</td><td>${d.readers}</td><td>${summary.partsSince && d.day >= summary.partsSince ? d.stayed : '-'}</td><td>${d.opens}</td></tr>`).join('')}</table></details>

<h2>האירועים שנפתחו הכי הרבה</h2>
<p class="meta">${EVENT_DAYS} הימים האחרונים</p>
${summary.events.length ? lines(summary.events.map(e => ({
    name: `<a href="/e/${esc(e.slug)}">${esc(e.title)}</a>`, n: e.opens, label: `${opened(e.opens)}${e.today ? `, ${e.today.toLocaleString('he-IL')} היום` : ''}`,
  }))) : '<p>עוד לא נפתחו אירועים.</p>'}

<h2>כניסות לכתבות באתרי החדשות</h2>
${summary.outsSince ? `<p class="meta">לחיצות על קישור לכתבה, מתוך האתר. נספר מ${longDay(summary.outsSince)}, והיום הזה חלקי.</p>
<h3>בכל יום</h3>
${chart('outs', entries)}
<details><summary>הכניסות לפי יום בטבלה</summary><table><tr><th>יום</th><th>כניסות</th></tr>
${days.filter(d => d.outs).reverse().map(d => `<tr><td>${longDay(d.day)}</td><td>${d.outs}</td></tr>`).join('')}</table></details>
<h3>לפי ערוץ</h3>
<p class="meta">${CHART_DAYS} הימים האחרונים</p>
${outlets()}` : '<p>יוצג אחרי שקורא ייכנס לכתבה מתוך האתר.</p>'}

<h2>פניות על זכויות יוצרים</h2>
${claimList(claims)}

<h2>דיווחים על טעויות</h2>
${reportList(reports)}

<h2>איך קוראים באתר</h2>
${summary.partsSince ? `<p class="meta">${CHART_DAYS} הימים האחרונים. הנתונים האלה נספרים מ${longDay(summary.partsSince)}.</p>
<h3>באיזו שעה</h3>
<p class="meta">פתיחות של עמודים לפי שעה בישראל. הקו העליון הוא ${opened(Math.max(1, ...hours.values()))}.</p>
${columns(Array.from({ length: 24 }, (_, h) => ({ name: `${h}:00`, n: hours.get(String(h)) ?? 0, label: opened(hours.get(String(h)) ?? 0) })))}
${axis('0:00', '23:00')}
<details><summary>השעות בטבלה</summary><table><tr><th>שעה</th><th>פתיחות</th></tr>
${Array.from({ length: 24 }, (_, h) => h).filter(h => hours.get(String(h))).map(h => `<tr><td>${h}:00</td><td>${hours.get(String(h))}</td></tr>`).join('')}</table></details>
<h3>אילו עמודים</h3>
${lines(Object.entries(PAGE_NAMES).map(([key, name]) => ({ name, n: views.get(key) ?? 0, label: opened(views.get(key) ?? 0) })).sort((a, b) => b.n - a.n))}
<h3>טלפון או מחשב</h3>
<p class="meta">כל קורא נספר פעם אחת ביום</p>
${shares('device', DEVICE_NAMES)}
<h3>חדשים או חוזרים</h3>
<p class="meta">חדש הוא מי שלא נכנס ב-35 הימים שלפני כן. כל קורא נספר פעם אחת ביום.</p>
${shares('reader', READER_NAMES)}` : '<p>שעות, עמודים, סוג המכשיר וקוראים חדשים יופיעו כאן אחרי הכניסה הבאה של קורא.</p>'}

<h2>לפי חודש</h2>
<table><tr><th>חודש</th><th>קוראים שונים</th><th>קבועים</th></tr>
${(summary.months.length ? summary.months : [month]).map(m => `<tr><td>${monthYear(m.month)}</td><td>${m.readers}</td><td>${m.regular}</td></tr>`).join('')}</table>`;
}
