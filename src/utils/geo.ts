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
 * Simple arithmetic mean of coordinates.
 */
export function arithmeticCentroid(points: Coordinates[]): Coordinates {
  if (points.length === 0) {
    return { lat: 10.7769, lng: 106.7009 };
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
 * Geometric Median via Weiszfeld's iterative algorithm (minimizes total sum of distances).
 */
export function geometricMedian(points: Coordinates[], maxIterations = 40): Coordinates {
  if (points.length === 0) return { lat: 10.7769, lng: 106.7009 };
  if (points.length === 1) return { ...points[0] };
  if (points.length === 2) return arithmeticCentroid(points);

  let current = arithmeticCentroid(points);
  const epsilon = 1e-6;

  for (let iter = 0; iter < maxIterations; iter++) {
    let weightedLat = 0;
    let weightedLng = 0;
    let totalWeight = 0;

    for (const p of points) {
      const dist = haversineMeters(current, p);
      if (dist < 1) return current;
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

interface Point2D {
  x: number;
  y: number;
}

interface Circle2D {
  x: number;
  y: number;
  r: number;
}

function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function circleFromTwoPoints(a: Point2D, b: Point2D): Circle2D {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    r: dist2D(a, b) / 2,
  };
}

function circleFromThreePoints(a: Point2D, b: Point2D, c: Point2D): Circle2D | null {
  const ax = a.x;
  const ay = a.y;
  const bx = b.x;
  const by = b.y;
  const cx = c.x;
  const cy = c.y;

  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-9) return null;

  const aSq = ax * ax + ay * ay;
  const bSq = bx * bx + by * by;
  const cSq = cx * cx + cy * cy;

  const ux = (aSq * (by - cy) + bSq * (cy - ay) + cSq * (ay - by)) / d;
  const uy = (aSq * (cx - bx) + bSq * (ax - cx) + cSq * (bx - ax)) / d;

  return {
    x: ux,
    y: uy,
    r: Math.hypot(ux - ax, uy - ay),
  };
}

function enclosesAll(circle: Circle2D, pts: Point2D[]): boolean {
  const tol = 1e-4;
  return pts.every((p) => Math.hypot(p.x - circle.x, p.y - circle.y) <= circle.r + tol);
}

/**
 * Exact Minimax Center (Smallest Enclosing Circle center in local projected meters).
 * Minimizes the maximum distance any single participant has to travel — ensuring true
 * individual fairness even when 2-3 people are clustered together and 1 person is far away.
 */
export function minimaxCenter(points: Coordinates[]): Coordinates {
  if (points.length === 0) return { lat: 10.7769, lng: 106.7009 };
  if (points.length === 1) return { ...points[0] };
  if (points.length === 2) return arithmeticCentroid(points);

  const origin = arithmeticCentroid(points);
  const metersPerLat = 111320;
  const metersPerLng = 111320 * Math.cos(toRadians(origin.lat));

  const projected: Point2D[] = points.map((p) => ({
    x: (p.lng - origin.lng) * metersPerLng,
    y: (p.lat - origin.lat) * metersPerLat,
  }));

  let best: Circle2D | null = null;

  // Check all 2-point diameter circles
  for (let i = 0; i < projected.length; i++) {
    for (let j = i + 1; j < projected.length; j++) {
      const candidate = circleFromTwoPoints(projected[i], projected[j]);
      if ((!best || candidate.r < best.r) && enclosesAll(candidate, projected)) {
        best = candidate;
      }
    }
  }

  // Check all 3-point circumcircles
  for (let i = 0; i < projected.length; i++) {
    for (let j = i + 1; j < projected.length; j++) {
      for (let k = j + 1; k < projected.length; k++) {
        const candidate = circleFromThreePoints(projected[i], projected[j], projected[k]);
        if (candidate && (!best || candidate.r < best.r) && enclosesAll(candidate, projected)) {
          best = candidate;
        }
      }
    }
  }

  if (!best) return origin;

  return {
    lat: origin.lat + best.y / metersPerLat,
    lng: origin.lng + best.x / metersPerLng,
  };
}

/**
 * Generates an evenly spaced grid inside the bounding box of all participants
 * (plus Minimax Center & Centroid) so TomTom Matrix v2 / OSRM evaluates real road
 * distances and travel times across the entire central region — not just around one dot.
 */
export function generateCandidateGrid(points: Coordinates[], maxCandidates = 25): Coordinates[] {
  const minimax = minimaxCenter(points);
  const centroid = arithmeticCentroid(points);

  if (points.length < 2) return [minimax];

  const minLat = Math.min(...points.map((p) => p.lat));
  const maxLat = Math.max(...points.map((p) => p.lat));
  const minLng = Math.min(...points.map((p) => p.lng));
  const maxLng = Math.max(...points.map((p) => p.lng));

  const latSpan = maxLat - minLat;
  const lngSpan = maxLng - minLng;

  const candidates: Coordinates[] = [minimax];
  if (haversineMeters(minimax, centroid) > 100) {
    candidates.push(centroid);
  }

  // If points are nearly collinear (e.g. 2 people or along 1 road), sample along the segment + perpendiculars
  if (latSpan < 0.002 || lngSpan < 0.002) {
    const maxRadius = Math.max(...points.map((p) => haversineMeters(minimax, p)), 400);
    const offset = Math.min(2000, Math.max(300, maxRadius * 0.28));
    const latDeg = offset / 111320;
    const lngDeg = offset / (111320 * Math.cos(toRadians(minimax.lat)));
    for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
      const rad = toRadians(deg);
      candidates.push({
        lat: minimax.lat + Math.cos(rad) * latDeg,
        lng: minimax.lng + Math.sin(rad) * lngDeg,
      });
    }
    return candidates.slice(0, maxCandidates);
  }

  // Choose grid resolution that fits inside maxCandidates (e.g. 4x5 or 4x4 + minimax/centroid <= 25)
  const remaining = Math.max(4, maxCandidates - candidates.length);
  const side = Math.min(5, Math.max(2, Math.floor(Math.sqrt(remaining))));

  for (let r = 1; r <= side; r++) {
    for (let c = 1; c <= side; c++) {
      const pt: Coordinates = {
        lat: minLat + (latSpan * r) / (side + 1),
        lng: minLng + (lngSpan * c) / (side + 1),
      };
      if (candidates.every((existing) => haversineMeters(existing, pt) > 150)) {
        candidates.push(pt);
      }
      if (candidates.length >= maxCandidates) break;
    }
    if (candidates.length >= maxCandidates) break;
  }

  return candidates.slice(0, maxCandidates);
}

/**
 * Creates a GeoJSON Polygon approximating a circle of `radiusMeters` around `center`.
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
