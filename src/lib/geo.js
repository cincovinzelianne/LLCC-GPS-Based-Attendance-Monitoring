export function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function isWithinAccurateRadius(distance, accuracy, radius) {
  return Number.isFinite(distance) &&
    Number.isFinite(accuracy) &&
    Number.isFinite(radius) &&
    distance >= 0 &&
    accuracy >= 0 &&
    radius >= 0 &&
    distance + accuracy <= radius;
}
