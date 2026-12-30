// Prints readers' reports of mistakes that were not checked yet. All of them are on the site, at /stats.
// `npm run inbox -- done <key> "<what was found>"` marks one as checked. Add `--local` for the local copy.
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2).filter(a => a !== '--local');
const where = process.argv.includes('--local') ? '--local' : '--remote';
const kv = (...args: string[]) => execFileSync('npx', ['wrangler', 'kv', 'key', ...args, '--binding', 'SITE', where],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const keys = (prefix: string) => JSON.parse(kv('list', '--prefix', prefix)) as { name: string }[];

const [command, key, ...found] = args;
if (command === 'done') {
  const text = found.join(' ').trim();
  if (!key || !/^(report|claim):/.test(key) || !text) throw new Error('Give the key of the report, and what was found');
  if (!keys(key).some(k => k.name === key)) throw new Error(`There is no report ${key}`);
  kv('put', `checked:${key}`, text);
  console.log(`Marked as checked: ${key}`);
} else {
  const checked = new Set(keys('checked:').map(k => k.name));
  for (const { name } of keys('report:').filter(k => !checked.has(`checked:${k.name}`))) {
    const { at, slug, text } = JSON.parse(kv('get', name)) as { at: string; slug: string; text: string };
    console.log(`${name}\n  ${at} /e/${slug}\n  ${text.replace(/\s+/g, ' ')}`);
  }
  // Who wrote it and how to answer are only on /stats, so that they do not get into a log.
  for (const { name } of keys('claim:').filter(k => !checked.has(`checked:${k.name}`))) {
    const { at, owner, link } = JSON.parse(kv('get', name)) as { at: string; owner: string; link: string };
    console.log(`${name}\n  ${at} A message about rights, for the editor to answer. From: ${owner}. About: ${link}`);
  }
}
