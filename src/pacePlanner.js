export function parseTimeString(value) {
  const parts = value.trim().split(':').map(Number);
  if (parts.length === 1) return parts[0] * 60;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return NaN;
}

export function formatPace(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

export function formatClockTime(seconds) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function parseGoal(goalType, value, totalDistanceKm = null) {
  const seconds = parseTimeString(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  if (goalType === 'duration') {
    return {
      type: 'duration',
      totalSeconds: seconds,
      paceSeconds: totalDistanceKm ? seconds / totalDistanceKm : null,
    };
  }
  return {
    type: 'pace',
    paceSeconds: seconds,
    totalSeconds: totalDistanceKm ? seconds * totalDistanceKm : null,
  };
}

export function buildPlanForRoute(segments, goal, fallbackBasePace) {
  const basePace = goal.paceSeconds || fallbackBasePace;

  // Coeficientes por porcentaje de pendiente (más intuitivo):
  // Para subida: cada 1% de pendiente añade aproximadamente un 4% al tiempo.
  // Para bajada: cada 1% de pendiente reduce aproximadamente un 2% al tiempo.
  const alphaUpPerPercent = 0.04; // 4% por cada 1% de subida
  const alphaDownPerPercent = 0.02; // 2% por cada 1% de bajada

  const rawSegmentTimes = segments.map(segment => {
    // grade viene como ratio (p.ej. 0.01 = 1%). Convertimos a porcentaje.
    const gradePercent = Math.max(-10, Math.min(10, segment.grade * 100));
    let adjustment = 1;
    if (gradePercent >= 0) {
      adjustment = 1 + alphaUpPerPercent * gradePercent;
    } else {
      adjustment = 1 - alphaDownPerPercent * Math.abs(gradePercent);
    }
    // evitar ajustes extremos
    const clampedAdjustment = Math.max(0.8, Math.min(1.3, adjustment));
    return basePace * clampedAdjustment * segment.distanceKm;
  });

  const totalRawSeconds = rawSegmentTimes.reduce((sum, value) => sum + value, 0);
  const targetTotalSeconds = goal.totalSeconds || rawSegmentTimes.length * basePace;
  const scale = targetTotalSeconds / totalRawSeconds;

  return segments.map((segment, index) => {
    const segSeconds = rawSegmentTimes[index] * scale;
    return {
      distanceKm: segment.distanceKm,
      grade: segment.grade,
      targetSeconds: segSeconds,
      targetPace: segSeconds / segment.distanceKm,
    };
  });
}

export function buildManualPlan(segmentCount, distanceKm, paces) {
  const segments = [];
  const baseDistance = distanceKm / segmentCount;
  for (let i = 0; i < segmentCount; i++) {
    segments.push({
      distanceKm: i === segmentCount - 1 ? distanceKm - baseDistance * (segmentCount - 1) : baseDistance,
      targetPace: paces[i],
      targetSeconds: paces[i] * (i === segmentCount - 1 ? distanceKm - baseDistance * (segmentCount - 1) : baseDistance),
    });
  }
  return segments;
}

export function totalPlanSeconds(plan) {
  return plan.reduce((sum, segment) => sum + segment.targetSeconds, 0);
}

export function totalPlanDistance(plan) {
  return plan.reduce((sum, segment) => sum + segment.distanceKm, 0);
}
