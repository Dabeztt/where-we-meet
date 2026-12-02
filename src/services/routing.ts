import type {
  Coordinates,
  MidpointResult,
  MidpointStrategy,
  Participant,
  RouteLeg,
  TransportMode,
  Venue,
} from '../types';
import { buildVenueMetrics, estimateLeg } from '../utils/fairness';
import { generateCandidateGrid, geometricMedian } from '../utils/geo';

const OSRM_BASE = 'https://router.project-osrm.org';

interface OsrmTableResponse {
  code: string;
  durations?: (number | null)[][];
  distances?: (number | null)[][];
}

interface OsrmRouteResponse {
  code: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: {
      type: 'LineString';
      coordinates: [number, number][];
    };
  }>;
}

function toOsrmProfile(mode: TransportMode): string {
  return mode === 'foot' ? 'foot' : 'driving';
}

function formatCoordList(coords: Coordinates[]): string {
  return coords.map((c) => `${c.lng.toFixed(5)},${c.lat.toFixed(5)}`).join(';');
}

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Finds the fairest midpoint among all valid participants.
 * - 'geometric': instant Weiszfeld geometric median.
 * - 'fair-route': evaluates a candidate grid with OSRM Table API to minimize
 *   worst-case travel time and spread across bridges/rivers/road networks.
 */
export async function findOptimalMidpoint(
  participants: Participant[],
  strategy: MidpointStrategy,
  mode: TransportMode,
): Promise<MidpointResult> {
  const validCoords = participants
    .map((p) => p.coords)
    .filter((c): c is Coordinates => c !== null);

  const fallbackPoint = geometricMedian(validCoords);

  if (strategy === 'geometric' || validCoords.length < 2) {
    return {
      coords: fallbackPoint,
      strategyUsed: 'geometric',
    };
  }

  try {
    const candidates = generateCandidateGrid(validCoords);
    const allPoints = [...validCoords, ...candidates];
    const sources = validCoords.map((_, idx) => idx).join(';');
    const destinations = candidates.map((_, idx) => validCoords.length + idx).join(';');

    const profile = toOsrmProfile(mode);
    const url = `${OSRM_BASE}/table/v1/${profile}/${formatCoordList(allPoints)}?sources=${sources}&destinations=${destinations}&annotations=duration`;

    const res = await fetchWithTimeout(url, 6500);
    if (!res.ok) throw new Error(`OSRM table status ${res.status}`);
    const data = (await res.json()) as OsrmTableResponse;
    if (data.code !== 'Ok' || !data.durations) {
      throw new Error('OSRM table invalid payload');
    }

    let bestIndex = 0;
    let bestObjective = Number.POSITIVE_INFINITY;

    for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
      const durations: number[] = [];
      let valid = true;

      for (let pIdx = 0; pIdx < validCoords.length; pIdx++) {
        const val = data.durations[pIdx]?.[cIdx];
        if (val === null || val === undefined || !Number.isFinite(val)) {
          valid = false;
          break;
        }
        durations.push(val);
      }

      if (!valid || durations.length === 0) continue;

      const maxD = Math.max(...durations);
      const minD = Math.min(...durations);
      const avgD = durations.reduce((s, v) => s + v, 0) / durations.length;
      const spread = maxD - minD;

      // Objective balances min-max commute with fairness spread & reasonable total time
      const objective = maxD * 0.55 + spread * 0.35 + avgD * 0.25;
      if (objective < bestObjective) {
        bestObjective = objective;
        bestIndex = cIdx;
      }
    }

    return {
      coords: candidates[bestIndex] ?? fallbackPoint,
      strategyUsed: 'fair-route',
    };
  } catch {
    return {
      coords: fallbackPoint,
      strategyUsed: 'geometric',
      note: 'Đang tạm dùng trung điểm địa lý do máy chủ tuyến đường phản hồi chậm.',
    };
  }
}

/**
 * Enriches the top candidate venues with real OSRM road travel times & distances
 * in a single batched Table API request so ranking and FairnessBars are accurate.
 */
export async function enrichVenuesWithTableDurations(
  participants: Participant[],
  venues: Venue[],
  midpoint: Coordinates,
  mode: TransportMode,
): Promise<Venue[]> {
  const validParticipants = participants.filter((p) => p.coords !== null);
  if (validParticipants.length < 2 || venues.length === 0) return venues;

  // OSRM public server comfortably handles up to ~35 coordinates per Table call
  const batchLimit = Math.min(venues.length, 24);
  const targetVenues = venues.slice(0, batchLimit);

  try {
    const allCoords: Coordinates[] = [
      ...validParticipants.map((p) => p.coords!),
      ...targetVenues.map((v) => v.coords),
    ];

    const sources = validParticipants.map((_, i) => i).join(';');
    const destinations = targetVenues.map((_, i) => validParticipants.length + i).join(';');
    const profile = toOsrmProfile(mode);

    const url = `${OSRM_BASE}/table/v1/${profile}/${formatCoordList(allCoords)}?sources=${sources}&destinations=${destinations}&annotations=duration,distance`;

    const res = await fetchWithTimeout(url, 7000);
    if (!res.ok) return venues;

    const data = (await res.json()) as OsrmTableResponse;
    if (data.code !== 'Ok' || !data.durations || !data.distances) return venues;

    const enrichedTop = targetVenues.map((venue, vIdx) => {
      const legs: RouteLeg[] = validParticipants.map((participant, pIdx) => {
        const dur = data.durations?.[pIdx]?.[vIdx];
        const dist = data.distances?.[pIdx]?.[vIdx];

        if (
          typeof dur === 'number' &&
          typeof dist === 'number' &&
          Number.isFinite(dur) &&
          Number.isFinite(dist)
        ) {
          return {
            participantId: participant.id,
            participantName: participant.name,
            color: participant.color,
            distanceMeters: Math.round(dist),
            durationSeconds: Math.max(60, Math.round(dur)),
            geometry: [
              [participant.coords!.lng, participant.coords!.lat],
              [venue.coords.lng, venue.coords.lat],
            ],
            isEstimated: false,
          };
        }

        return estimateLeg(participant, venue.coords, mode);
      });

      return {
        ...venue,
        metrics: buildVenueMetrics(legs, venue.coords, midpoint),
      };
    });

    return [...enrichedTop, ...venues.slice(batchLimit)];
  } catch {
    return venues;
  }
}

/**
 * Fetches static GeoJSON road polylines from each participant to the selected venue.
 */
export async function fetchStaticRoutesToVenue(
  participants: Participant[],
  venueCoords: Coordinates,
  mode: TransportMode,
): Promise<RouteLeg[]> {
  const validParticipants = participants.filter((p) => p.coords !== null);
  const profile = toOsrmProfile(mode);

  const tasks = validParticipants.map(async (participant): Promise<RouteLeg> => {
    const start = participant.coords!;
    const coordStr = `${start.lng.toFixed(5)},${start.lat.toFixed(5)};${venueCoords.lng.toFixed(5)},${venueCoords.lat.toFixed(5)}`;
    const url = `${OSRM_BASE}/route/v1/${profile}/${coordStr}?overview=full&geometries=geojson`;

    try {
      const res = await fetchWithTimeout(url, 6500);
      if (!res.ok) throw new Error(`Route status ${res.status}`);
      const data = (await res.json()) as OsrmRouteResponse;
      const route = data.routes?.[0];
      if (data.code !== 'Ok' || !route || !route.geometry?.coordinates?.length) {
        throw new Error('No route returned');
      }

      return {
        participantId: participant.id,
        participantName: participant.name,
        color: participant.color,
        distanceMeters: Math.round(route.distance),
        durationSeconds: Math.max(60, Math.round(route.duration)),
        geometry: route.geometry.coordinates,
        isEstimated: false,
      };
    } catch {
      return estimateLeg(participant, venueCoords, mode);
    }
  });

  return Promise.all(tasks);
}
