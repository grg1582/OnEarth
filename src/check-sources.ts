import { fetchSource } from './fetch-source.ts';
import { SOURCES, WAITING } from './sources.ts';

for (const [label, list] of [['in use', SOURCES], ['waiting', WAITING]] as const) {
  for (const { source, articles, errors } of await Promise.all(list.map(fetchSource))) {
    console.log(`${label}\t${source.id}\t${articles.length ? 'OK' : 'FAILED'}\t${articles.length}\t${errors.join('; ')}`);
  }
}
