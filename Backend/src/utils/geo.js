// Plain-maths geography: no geocoding service and no third-party calls.

const EARTH_RADIUS_KM = 6371.0088;
const toRad = (degrees) => (degrees * Math.PI) / 180;

export const isValidLatLng = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

// A GeoJSON Point stores [longitude, latitude].
export const toPoint = (latitude, longitude) => ({ type: "Point", coordinates: [roundCoordinate(longitude), roundCoordinate(latitude)] });

// ~1 metre of precision is plenty and avoids storing false precision.
export const roundCoordinate = (value) => Math.round(value * 1e5) / 1e5;

// Returns { lat, lng } for a stored GeoJSON Point, or null if it is missing or malformed.
export const readPoint = (point) => {
  const coordinates = point?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;

  const [lng, lat] = coordinates;
  return isValidLatLng(lat, lng) ? { lat, lng } : null;
};

// Great-circle distance in kilometres (haversine).
export const haversineKm = (a, b) => {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
};

// 1 at the centre, falling linearly to 0 at the edge of the radius, 0 beyond it.
export const proximity = (distanceKm, radiusKm) => (radiusKm > 0 ? Math.max(0, 1 - distanceKm / radiusKm) : 0);
