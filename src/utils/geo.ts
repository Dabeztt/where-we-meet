import type { Coordinates } from '../types';

const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle distance between two coordinates in meters (Haversine formula).
 */
export function haversineMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Simple arithmetic mean of coordinates (fast starting estimate).
 */
export function arithmeticCentroid(points: Coordinates[]): Coordinates {
  if (points.length === 0) {
    return { lat: 10.7769, lng: 106.7009 }; // Ho Chi Minh City center default
  }
  const sum = points.reduce(
    (acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }),
    { lat: 0, lng: 0 },
  );
  return {
    lat: sum.lat / points.length,
    lng: sum.lng / points.length,
  };
}

/**
 * Geometric Median via Weiszfeld's iterative algorithm.
 * Minimizes sum of distances to all participants and is more robust
 * against a single far-away outlier than a plain centroid.
 */
export function geometricMedian(points: Coordinates[], maxIterations = 40): Coordinates {
  if (points.length === 0) {
    return { lat: 10.7769, lng: 106.7009 };
  }
  if (points.length === 1) {
    return { ...points[0] };
  }
  if (points.length === 2) {
    return arithmeticCentroid(points);
  }

  let current = arithmeticCentroid(points);
  const epsilon = 1e-6;

  for (let iter = 0; iter < maxIterations; iter++) {
    let weightedLat = 0;
    let weightedLng = 0;
    let totalWeight = 0;

    for (const p of points) {
      const dist = haversineMeters(current, p);
      if (dist < 1) {
        // Current point coincides with a participant; stop gently
        return current;
      }
      const weight = 1 / dist;
      weightedLat += p.lat * weight;
      weightedLng += p.lng * weight;
      totalWeight += weight;
    }

    if (totalWeight === 0) break;

    const next: Coordinates = {
      lat: weightedLat / totalWeight,
      lng: weightedLng / totalWeight,
    };

    const shift = Math.hypot(next.lat - current.lat, next.lng - current.lng);
    current = next;
    if (shift < epsilon) break;
  }

  return current;
}

/**
 * Generates candidate meeting points around the geometric median so OSRM Table API
 * can evaluate real travel times (handling rivers, bridges, highways, one-way grids).
 */
export function generateCandidateGrid(points: Coordinates[]): Coordinates[] {
  const median = geometricMedian(points);
  const centroid = arithmeticCentroid(points);

  // Average spread from median to participants
  const avgRadius =
    points.reduce((sum, p) => sum + haversineMeters(median, p), 0) / Math.max(1, points.length);

  // Clamp candidate search ring between 400m and 2800m
  const ringOffsetMeters = Math.min(2800, Math.max(400, avgRadius * 0.28));
  const latDegPerMeter = 1 / 111320;
  const lngDegPerMeter = 1 / (111320 * Math.cos(toRadians(median.lat)));

  const candidates: Coordinates[] = [median];

  if (haversineMeters(median, centroid) > 120) {
    candidates.push(centroid);
  }

  // 8 compass directions around the median
  const bearings = [0, 45, 90, 135, 180, 225, 270, 315];
  for (const deg of bearings) {
    const rad = toRadians(deg);
    candidates.push({
      lat: median.lat + Math.cos(rad) * ringOffsetMeters * latDegPerMeter,
      lng: median.lng + Math.sin(rad) * ringOffsetMeters * lngDegPerMeter,
    });
  }

  return candidates;
}

/**
 * Creates a GeoJSON Polygon approximating a circle of `radiusMeters` around `center`.
 * Used by MapLibre GL to render the search radius ring.
 */
export function createCircleGeoJson(
  center: Coordinates,
  radiusMeters: number,
  steps = 64,
): GeoJSON.Feature<GeoJSON.Polygon> {
  const coords: [number, number][] = [];
  const latFactor = radiusMeters / 111320;
  const lngFactor = radiusMeters / (111320 * Math.cos(toRadians(center.lat)));

  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    coords.push([
      center.lng + Math.cos(angle) * lngFactor,
      center.lat + Math.sin(angle) * latFactor,
    ]);
  }

  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [coords],
    },
  };
}
