import { CITIES } from './cities.ts';

const USER_AGENT = 'TmunaMlea/0.1 (weather for a news site)';

/** Current temperature per city id, from MET Norway. A city that cannot be read is left out. */
export async function temperatures(): Promise<Record<string, number>> {
  const found = await Promise.all(CITIES.map(async ({ id, lat, lon }) => {
    try {
      const res = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lon}`, {
        headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15_000),
      });
      const body = await res.json() as { properties: { timeseries: { data: { instant: { details: { air_temperature: number } } } }[] } };
      return [id, Math.round(body.properties.timeseries[0]!.data.instant.details.air_temperature)] as const;
    } catch {
      return undefined;
    }
  }));
  return Object.fromEntries(found.filter(f => f !== undefined && Number.isFinite(f[1])) as [string, number][]);
}
