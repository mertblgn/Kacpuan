export type LatLng = { lat: number; lng: number };
export type Bounds = [[number, number], [number, number]];
export type Place = { boundingbox: string[]; address?: Record<string, string> };

const cache = new Map<string, unknown>();

async function get<T>(query: string): Promise<T> {
  if (cache.has(query)) return cache.get(query) as T;
  const res = await fetch(`/api/geo?${query}`);
  if (!res.ok) throw new Error(`geo ${res.status}`);
  const data = (await res.json()) as T;
  cache.set(query, data);
  return data;
}

export async function geocode(q: string): Promise<Bounds | null> {
  const [hit] = await get<Place[]>(new URLSearchParams({ q }).toString());
  if (!hit) return null;
  const [s, n, w, e] = hit.boundingbox.map(Number);
  return [[s, w], [n, e]];
}

export const reverse = ({ lat, lng }: LatLng) =>
  get<Place>(new URLSearchParams({ lat: lat.toFixed(5), lon: lng.toFixed(5) }).toString());

export function distanceKm(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export function boundsOf(points: LatLng[]): Bounds {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return [[Math.min(...lats) - 0.003, Math.min(...lngs) - 0.003], [Math.max(...lats) + 0.003, Math.max(...lngs) + 0.003]];
}
