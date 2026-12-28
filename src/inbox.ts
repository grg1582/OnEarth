// Prints readers' reports of mistakes, and how many readers came on each day.
// `npm run inbox`, or `npm run inbox -- --local` for the local copy.
import { execFileSync } from 'node:child_process';

const where = process.argv.includes('--local') ? '--local' : '--remote';
const kv = (...args: string[]) => execFileSync('npx', ['wrangler', 'kv', 'key', ...args, '--binding', 'SITE', where],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const keys = (prefix: string) => JSON.parse(kv('list', '--prefix', prefix)) as { name: string; metadata?: { days: number } }[];
/** Two days a week, on average, in the last four weeks. */
const REGULAR = 8;

for (const { name } of keys('report:')) {
  const { at, slug, text } = JSON.parse(kv('get', name)) as { at: string; slug: string; text: string };
  console.log(`${name}\n  ${at} /e/${slug}\n  ${text.replace(/\s+/g, ' ')}`);
}
const days = new Map<string, number[]>();
for (const { name, metadata } of keys('visit:')) {
  const day = name.split(':')[1]!;
  days.set(day, [...days.get(day) ?? [], metadata?.days ?? 1]);
}
for (const [day, counts] of [...days].sort()) {
  console.log(`${day}: ${counts.length} readers, ${counts.filter(n => n >= REGULAR).length} of them regular`);
}
