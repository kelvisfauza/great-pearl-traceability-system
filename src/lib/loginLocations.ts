export function savedCoordinate(latitude: unknown, longitude: unknown): { lat: number; lng: number } | null {
  if (latitude === null || latitude === undefined || latitude === '' || longitude === null || longitude === undefined || longitude === '') return null;
  const lat = Number(latitude), lng = Number(longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export function loginLocationSnapshot(position: { latitude: number; longitude: number; address: string } | null) {
  const point = position ? savedCoordinate(position.latitude, position.longitude) : null;
  return { latitude: point?.lat ?? null, longitude: point?.lng ?? null, location_address: point ? position?.address ?? null : null };
}

export function kampalaLoginTime(value: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Kampala', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value));
}

export function kampalaLoginDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}