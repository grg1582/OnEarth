import { fetchSource } from './fetch-source.ts';
import { LINK_ONLY, SOURCES, WAITING } from './sources.ts';

for (const [label, list] of [['in use', SOURCES], ['link only', LINK_ONLY.filter(s => s.urls.length)], ['waiting', WAITING]] as const) {
  for (const { source, articles, errors } of await Promise.all(list.map(fetchSource))) {
    console.log(`${label}\t${source.id}\t${articles.length ? 'OK' : 'FAILED'}\t${articles.length}\t${errors.join('; ')}`);
  }
}
