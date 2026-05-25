const toRadians = degrees => (degrees * Math.PI) / 180;

export function haversineDistance(pointA, pointB) {
  const R = 6371000;
  const lat1 = toRadians(pointA.lat);
  const lat2 = toRadians(pointB.lat);
  const dLat = lat2 - lat1;
  const dLon = toRadians(pointB.lon - pointA.lon);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function parseGPX(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const trackPoints = Array.from(doc.querySelectorAll('trkpt'));
  if (!trackPoints.length) {
    throw new Error('GPX inválido o no contiene puntos de track.');
  }

  const points = trackPoints.map(node => ({
    lat: parseFloat(node.getAttribute('lat')),
    lon: parseFloat(node.getAttribute('lon')),
    ele: parseFloat(node.querySelector('ele')?.textContent ?? '0'),
    time: node.querySelector('time')?.textContent ? new Date(node.querySelector('time').textContent) : null,
  }));

  const route = points.reduce(
    (acc, point, index) => {
      if (index === 0) {
        acc.points.push({ ...point, distFromPrev: 0, elevDiff: 0 });
      } else {
        const prev = points[index - 1];
        const distance = haversineDistance(prev, point);
        const elevDiff = point.ele - prev.ele;
        acc.totalDistance += distance;
        acc.totalElevation += Math.max(0, elevDiff);
        acc.points.push({ ...point, distFromPrev: distance, elevDiff });
      }
      return acc;
    },
    { points: [], totalDistance: 0, totalElevation: 0 }
  );

  const totalKm = route.totalDistance / 1000;
  const totalTimeSeconds = points.every(p => p.time) ?
    (points[points.length - 1].time - points[0].time) / 1000 :
    null;

  return {
    points: route.points,
    totalDistanceKm: totalKm,
    totalElevation: route.totalElevation,
    totalTimeSeconds,
  };
}
