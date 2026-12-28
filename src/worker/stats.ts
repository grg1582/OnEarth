import { CHART_DAYS, EVENT_DAYS, REGULAR_DAYS, type Summary } from './counter.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const format = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', ...options });
  return (day: string) => f.format(new Date(day));
};
const shortDay = format({ day: 'numeric', month: 'numeric' });
const longDay = format({ weekday: 'long', day: 'numeric', month: 'long' });
const monthName = format({ month: 'long' });
const monthYear = format({ month: 'long', year: 'numeric' });
const count = (n: number, one: string, many: string) => (n === 1 ? one : `${n.toLocaleString('he-IL')} ${many}`);
const readers = (n: number) => (n ? count(n, 'קורא אחד', 'קוראים') : 'אין קוראים');

/** The private page with the site's own counts, for `day` and the time before it. */
export function statsBody(summary: Summary, day: string): string {
  const byDay = new Map(summary.days.map(d => [d.day, d.readers]));
  const days = Array.from({ length: CHART_DAYS }, (_, i) => {
    const at = new Date(Date.parse(day) - (CHART_DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day: at, readers: byDay.get(at) ?? 0 };
  });
  const most = Math.max(1, ...days.map(d => d.readers));
  const month = summary.months.find(m => m.month === day.slice(0, 7)) ?? { month: day.slice(0, 7), readers: 0, regular: 0 };
  const tile = (name: string, value: number, note = '') =>
    `<div><dt>${name}</dt><dd>${value.toLocaleString('he-IL')}</dd>${note && `<dd class="meta">${note}</dd>`}</div>`;
  const top = Math.max(1, ...summary.events.map(e => e.opens));

  return `<p class="meta">${longDay(day)}</p>
<dl class="tiles">${tile('קוראים היום', days.at(-1)!.readers)}
${tile(`קוראים שונים ב${monthName(month.month)}`, month.readers)}
${tile('מתוכם קוראים קבועים', month.regular, `נכנסו לפחות ב-${REGULAR_DAYS} ימים שונים בחודש`)}</dl>

<h2>קוראים בכל יום</h2>
<p class="meta">${CHART_DAYS} הימים האחרונים. הקו העליון הוא ${readers(most)}.</p>
<ol class="chart">${days.map(d => `<li tabindex="0" aria-label="${longDay(d.day)}: ${readers(d.readers)}"><i style="height:${(d.readers * 100) / most}%"></i><span><bdi>${shortDay(d.day)}</bdi>: ${readers(d.readers)}</span></li>`).join('')}</ol>
<p class="axis meta"><span>${shortDay(days[0]!.day)}</span><span>היום</span></p>
<details><summary>אותם נתונים בטבלה</summary><table><tr><th>יום</th><th>קוראים</th></tr>
${days.filter(d => d.readers).reverse().map(d => `<tr><td>${longDay(d.day)}</td><td>${d.readers}</td></tr>`).join('')}</table></details>

<h2>האירועים שנפתחו הכי הרבה</h2>
<p class="meta">${EVENT_DAYS} הימים האחרונים</p>
${summary.events.length ? `<ol class="opened">${summary.events.map(e => `<li><a href="/e/${esc(e.slug)}">${esc(e.title)}</a>
<div><p><i style="width:${(e.opens * 100) / top}%"></i></p><span>${count(e.opens, 'פתיחה אחת', 'פתיחות')}</span></div></li>`).join('')}</ol>` : '<p>עוד לא נפתחו אירועים.</p>'}

<h2>לפי חודש</h2>
<table><tr><th>חודש</th><th>קוראים שונים</th><th>קבועים</th></tr>
${(summary.months.length ? summary.months : [month]).map(m => `<tr><td>${monthYear(m.month)}</td><td>${m.readers}</td><td>${m.regular}</td></tr>`).join('')}</table>`;
}
