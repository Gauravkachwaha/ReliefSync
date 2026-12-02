const number = (name, fallback, min, max) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= min ? Math.min(value, max) : fallback;
};

export function getLocationConfig() {
  return {
    // A fix less precise than this is treated as "no coordinates": it would mislead ranking.
    maxAccuracyMeters: number("LOCATION_MAX_ACCURACY_M", 5000, 1, 100000),
    // Radius assumed for an NGO that set a service centre but no radius.
    defaultNgoRadiusKm: number("LOCATION_DEFAULT_NGO_RADIUS_KM", 50, 1, 500),
    // Points an NGO can gain for being right at the incident (0 at the edge of its radius).
    ngoDistanceWeight: number("LOCATION_NGO_DISTANCE_WEIGHT", 40, 0, 200),
    // Volunteers: bonus points and the distance at which the bonus fades to zero.
    volunteerDistanceWeight: number("LOCATION_VOLUNTEER_DISTANCE_WEIGHT", 15, 0, 100),
    volunteerRadiusKm: number("LOCATION_VOLUNTEER_RADIUS_KM", 25, 1, 500),
  };
}
