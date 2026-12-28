export interface City { id: string; name: string; lat: number; lon: number }

/** The reader is matched to the nearest one. */
export const CITIES: City[] = [
  { id: 'jerusalem', name: 'ירושלים', lat: 31.77, lon: 35.21 },
  { id: 'tel-aviv', name: 'תל אביב', lat: 32.08, lon: 34.78 },
  { id: 'haifa', name: 'חיפה', lat: 32.79, lon: 34.99 },
  { id: 'beer-sheva', name: 'באר שבע', lat: 31.25, lon: 34.79 },
  { id: 'rishon', name: 'ראשון לציון', lat: 31.96, lon: 34.80 },
  { id: 'petah-tikva', name: 'פתח תקווה', lat: 32.09, lon: 34.89 },
  { id: 'bnei-brak', name: 'בני ברק', lat: 32.08, lon: 34.83 },
  { id: 'ashdod', name: 'אשדוד', lat: 31.80, lon: 34.65 },
  { id: 'netanya', name: 'נתניה', lat: 32.32, lon: 34.85 },
  { id: 'modiin', name: 'מודיעין', lat: 31.90, lon: 35.01 },
  { id: 'umm-al-fahm', name: 'אום אל-פחם', lat: 32.52, lon: 35.15 },
  { id: 'nazareth', name: 'נצרת', lat: 32.70, lon: 35.30 },
  { id: 'rahat', name: 'רהט', lat: 31.39, lon: 34.75 },
  { id: 'tiberias', name: 'טבריה', lat: 32.79, lon: 35.53 },
  { id: 'kiryat-shmona', name: 'קריית שמונה', lat: 33.21, lon: 35.57 },
  { id: 'eilat', name: 'אילת', lat: 29.56, lon: 34.95 },
];

/** In degrees, about 65 km. Farther away the reader is probably abroad. */
const NEAR = 0.6;

export function nearestCity(lat: number, lon: number): City | undefined {
  const far = (c: City) => (c.lat - lat) ** 2 + ((c.lon - lon) * Math.cos(lat * Math.PI / 180)) ** 2;
  const best = CITIES.reduce((a, b) => (far(b) < far(a) ? b : a));
  return far(best) < NEAR ** 2 ? best : undefined;
}

/** Degrees by UTC hour, such as "2026-12-28T15", for one city. */
export type Forecast = Record<string, number>;

export function temperatureAt(forecast: Forecast | undefined, now: Date): number | undefined {
  return forecast?.[now.toISOString().slice(0, 13)];
}
