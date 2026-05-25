export function buildRouteSegments(points, segmentLengthKm = 1) {
  const segments = [];
  let currentDistance = 0;
  let segmentDistance = 0;
  let segmentElevation = 0;
  let segmentStart = points[0];

  for (let i = 1; i < points.length; i++) {
    const point = points[i];
    const prev = points[i - 1];
    const stepKm = point.distFromPrev / 1000;
    const remaining = segmentLengthKm - segmentDistance;

    if (segmentDistance + stepKm >= segmentLengthKm) {
      const ratio = remaining / stepKm;
      const elevAtBoundary = prev.ele + (point.ele - prev.ele) * ratio;
      const boundary = { ...point, ele: elevAtBoundary, distFromPrev: remaining * 1000, elevDiff: elevAtBoundary - prev.ele };
      segmentElevation += boundary.elevDiff;
      segmentDistance += remaining;
      segments.push({
        distanceKm: segmentLengthKm,
        elevationGain: Math.max(0, segmentElevation),
        grade: segmentElevation / (segmentLengthKm * 1000),
      });
      const leftoverDistance = stepKm - remaining;
      currentDistance += remaining;
      segmentDistance = leftoverDistance;
      segmentElevation = point.ele - elevAtBoundary;
      segmentStart = point;
    } else {
      segmentDistance += stepKm;
      segmentElevation += point.elevDiff;
      currentDistance += stepKm;
    }
  }

  if (segmentDistance > 0.01) {
    segments.push({
      distanceKm: segmentDistance,
      elevationGain: Math.max(0, segmentElevation),
      grade: segmentElevation / (segmentDistance * 1000),
    });
  }

  return segments;
}
