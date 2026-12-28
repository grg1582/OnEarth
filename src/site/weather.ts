import { CITIES, type Forecast } from './cities.ts';

const USER_AGENT = 'TmunaMlea/0.1 (weather for a news site)';
/** Longer than the night, when the site is not updated. */
const HOURS = 24;

/** The hourly forecast per city id, from MET Norway. A city that cannot be read is left out. */
export async function forecasts(): Promise<Record<string, Forecast>> {
  const found = await Promise.all(CITIES.map(async ({ id, lat, lon }) => {
    try {
      const res = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lon}`, {
        headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(15_000),
      });
      const body = await res.json() as { properties: { timeseries: { time: string; data: { instant: { details: { air_temperature: number } } } }[] } };
      return [id, Object.fromEntries(body.properties.timeseries.slice(0, HOURS)
        .map(t => [t.time.slice(0, 13), Math.round(t.data.instant.details.air_temperature)]))] as const;
    } catch {
      return undefined;
    }
  }));
  return Object.fromEntries(found.filter(f => f !== undefined));
}
