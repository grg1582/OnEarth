// Prints readers' reports of mistakes. The counts of readers are on the site, at /stats.
// `npm run inbox`, or `npm run inbox -- --local` for the local copy.
import { execFileSync } from 'node:child_process';

const where = process.argv.includes('--local') ? '--local' : '--remote';
const kv = (...args: string[]) => execFileSync('npx', ['wrangler', 'kv', 'key', ...args, '--binding', 'SITE', where],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const keys = (prefix: string) => JSON.parse(kv('list', '--prefix', prefix)) as { name: string }[];

for (const { name } of keys('report:')) {
  const { at, slug, text } = JSON.parse(kv('get', name)) as { at: string; slug: string; text: string };
  console.log(`${name}\n  ${at} /e/${slug}\n  ${text.replace(/\s+/g, ' ')}`);
}
