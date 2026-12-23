import type { Place, Trip } from './types';

export function isPlace(value: unknown): value is Place {
  const p = value as Place | null;
  return !!p && typeof p.id === 'string' && !!p.id &&
    typeof p.name === 'string' && !!p.name.trim() &&
    Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 &&
    Number.isFinite(p.lon) && Math.abs(p.lon) <= 180;
}

export function spendingByPlace(trip: Pick<Trip, 'expenses' | 'visitedPlaces'>) {
  const totals = new Map<string, { place: Place; amount: number }>();
  function add(place: Place | undefined, amount: number) {
    if (!isPlace(place)) return;
    const row = totals.get(place.id);
    if (row) row.amount += amount;
    else totals.set(place.id, { place, amount });
  }
  if (Array.isArray(trip.visitedPlaces)) {
    for (const place of trip.visitedPlaces) add(place, 0);
  }
  for (const expense of trip.expenses) add(expense.place, expense.amount);
  return Array.from(totals.values());
}

export function placeAtPosition(trip: Trip, coords: GeolocationCoordinates): Place {
  const { latitude: lat, longitude: lon, accuracy } = coords;
  const pins = spendingByPlace(trip);
  const nearby = pins.filter(({ place }) =>
    Math.hypot(place.lat - lat, (place.lon - lon) * Math.cos(lat * Math.PI / 180)) * 111320 <= 15
  );
  if (accuracy <= 20 && nearby.length === 1) return nearby[0].place;

  const id = 'gps/' + lat.toFixed(5) + '/' + lon.toFixed(5);
  const existing = pins.find(row => row.place.id === id);
  if (existing) return existing.place;
  const names = new Set(pins.map(row => row.place.name));
  let number = 1;
  while (names.has('Điểm ghé ' + number)) number++;
  return { id, name: 'Điểm ghé ' + number, lat, lon };
}
