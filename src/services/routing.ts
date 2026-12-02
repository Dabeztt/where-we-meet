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
import { generateCandidateGrid, minimaxCenter } from '../utils/geo';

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

interface TomTomMatrixResponse {
  data?: Array<{
    originIndex: number;
    destinationIndex: number;
    routeSummary?: {
      lengthInMeters: number;
      travelTimeInSeconds: number;
      trafficDelayInSeconds?: number;
    };
  }>;
}

interface TomTomRouteResponse {
  routes?: Array<{
    summary: {
      lengthInMeters: number;
      travelTimeInSeconds: number;
      trafficDelayInSeconds?: number;
    };
    legs: Array<{
      points: Array<{ latitude: number; longitude: number }>;
    }>;
  }>;
}

interface MatrixCell {
  duration: number;
  distance: number;
}

function toOsrmProfile(mode: TransportMode): string {
  return mode === 'foot' ? 'foot' : 'driving';
}

function formatCoordList(coords: Coordinates[]): string {
  return coords.map((c) => `${c.lng.toFixed(5)},${c.lat.toFixed(5)}`).join(';');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 7000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Calls TomTom Synchronous Matrix Routing v2 (respects one-way streets, live traffic,
 * motorway avoidance for motorcycles, and road restrictions).
 * Synchronous limit is 100 cells (origins.length * destinations.length <= 100).
 */
async function fetchTomTomMatrix(
  origins: Coordinates[],
  destinations: Coordinates[],
  mode: TransportMode,
  apiKey: string,
): Promise<(MatrixCell | null)[][] | null> {
  const cleanKey = apiKey.trim();
  if (!cleanKey || origins.length === 0 || destinations.length === 0) return null;

  const maxDests = Math.max(1, Math.floor(100 / origins.length));
  const cappedDests = destinations.slice(0, maxDests);

  const options: Record<string, unknown> =
    mode === 'foot'
      ? {
          routeType: 'shortest',
          travelMode: 'pedestrian',
        }
      : {
          routeType: 'fastest',
          travelMode: 'car',
        };

  try {
    const body = {
      origins: origins.map((o) => ({ point: { latitude: o.lat, longitude: o.lng } })),
      destinations: cappedDests.map((d) => ({ point: { latitude: d.lat, longitude: d.lng } })),
      options,
    };
    const res = await fetchWithTimeout(
      `https://api.tomtom.com/routing/matrix/2?key=${encodeURIComponent(cleanKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      },
      8000,
    );
    if (!res.ok) return null;

    const payload = (await res.json()) as TomTomMatrixResponse;
    if (!Array.isArray(payload.data)) return null;

    const grid: (MatrixCell | null)[][] = Array.from({ length: origins.length }, () =>
      Array.from({ length: cappedDests.length }, () => null),
    );

    for (const item of payload.data) {
      if (item.routeSummary) {
        grid[item.originIndex][item.destinationIndex] = {
          duration: item.routeSummary.travelTimeInSeconds,
          distance: item.routeSummary.lengthInMeters,
        };
      }
    }

    return grid;
  } catch {
    return null;
  }
}

async function fetchOsrmMatrix(
  origins: Coordinates[],
  destinations: Coordinates[],
  mode: TransportMode,
): Promise<(MatrixCell | null)[][] | null> {
  try {
    const allPoints = [...origins, ...destinations];
    const sources = origins.map((_, i) => i).join(';');
    const dests = destinations.map((_, i) => origins.length + i).join(';');
    const profile = toOsrmProfile(mode);

    const url = `${OSRM_BASE}/table/v1/${profile}/${formatCoordList(allPoints)}?sources=${sources}&destinations=${dests}&annotations=duration,distance`;
    const res = await fetchWithTimeout(url, {}, 7000);
    if (!res.ok) return null;

    const data = (await res.json()) as OsrmTableResponse;
    if (data.code !== 'Ok' || !data.durations) return null;

    return origins.map((_, oIdx) =>
      destinations.map((__, dIdx) => {
        const dur = data.durations?.[oIdx]?.[dIdx];
        const dist = data.distances?.[oIdx]?.[dIdx];
        if (typeof dur !== 'number' || !Number.isFinite(dur)) return null;
        return {
          duration: dur,
          distance: typeof dist === 'number' && Number.isFinite(dist) ? dist : 0,
        };
      }),
    );
  } catch {
    return null;
  }
}

function pickBestCandidateFromMatrix(
  candidates: Coordinates[],
  matrix: (MatrixCell | null)[][],
  originCount: number,
): Coordinates | null {
  let bestIndex = -1;
  let bestObjective = Number.POSITIVE_INFINITY;

  const colCount = Math.min(candidates.length, matrix[0]?.length ?? 0);

  for (let cIdx = 0; cIdx < colCount; cIdx++) {
    const durations: number[] = [];
    const distances: number[] = [];
    let valid = true;

    for (let oIdx = 0; oIdx < originCount; oIdx++) {
      const cell = matrix[oIdx]?.[cIdx];
      if (!cell || !Number.isFinite(cell.duration)) {
        valid = false;
        break;
      }
      durations.push(cell.duration);
      distances.push(cell.distance);
    }

    if (!valid || durations.length === 0) continue;

    // Prioritize real road distance (km) over live traffic fluctuations
    // so the midpoint stays stable and centered on the actual road network.
    const kms = distances.map((d) => d / 1000);
    const mins = durations.map((d) => d / 60);

    const maxKm = Math.max(...kms);
    const minKm = Math.min(...kms);
    const avgKm = kms.reduce((s, v) => s + v, 0) / kms.length;
    const spreadKm = maxKm - minKm;
    const maxMin = Math.max(...mins);

    const objective = maxKm * 0.6 + avgKm * 0.25 + spreadKm * 0.15 + maxMin * 0.04;

    if (objective < bestObjective) {
      bestObjective = objective;
      bestIndex = cIdx;
    }
  }

  return bestIndex >= 0 ? candidates[bestIndex] : null;
}

/**
 * Finds the fairest midpoint among all valid participants.
 * - 'geometric': exact Minimax Center (smallest enclosing circle).
 * - 'fair-route': evaluates a 2-ring 18-point grid using TomTom Matrix Routing v2
 *   (with live traffic, one-way streets & motorbike motorway avoidance) or OSRM fallback.
 */
export async function findOptimalMidpoint(
  participants: Participant[],
  strategy: MidpointStrategy,
  mode: TransportMode,
  tomtomApiKey?: string,
): Promise<MidpointResult> {
  const validCoords = participants
    .map((p) => p.coords)
    .filter((c): c is Coordinates => c !== null);

  const fallbackPoint = minimaxCenter(validCoords);

  if (strategy === 'geometric' || validCoords.length < 2) {
    return {
      coords: fallbackPoint,
      strategyUsed: 'geometric',
      routingEngine: 'geometric',
    };
  }

  const maxCandidates = Math.max(6, Math.min(25, Math.floor(100 / validCoords.length)));
  const candidates = generateCandidateGrid(validCoords, maxCandidates);

  // 1. Try TomTom Matrix v2 first (supports live traffic + one-way + motorbike motorway avoidance)
  if (tomtomApiKey && tomtomApiKey.trim().length > 0) {
    const ttMatrix = await fetchTomTomMatrix(validCoords, candidates, mode, tomtomApiKey);
    if (ttMatrix) {
      const best = pickBestCandidateFromMatrix(candidates, ttMatrix, validCoords.length);
      if (best) {
        const modeText =
          mode === 'motorcycle'
            ? 'xe máy (tính đường 1 chiều & né cao tốc)'
            : mode === 'car'
              ? 'ô tô (tính đường 1 chiều)'
              : 'đi bộ';
        return {
          coords: best,
          strategyUsed: 'fair-route',
          routingEngine: 'tomtom',
          note: `Điểm giữa tính theo đường đi thực tế cho ${modeText}.`,
        };
      }
    }
  }

  // 2. Fallback to OSRM Table API
  const osrmMatrix = await fetchOsrmMatrix(validCoords, candidates, mode);
  if (osrmMatrix) {
    const best = pickBestCandidateFromMatrix(candidates, osrmMatrix, validCoords.length);
    if (best) {
      return {
        coords: best,
        strategyUsed: 'fair-route',
        routingEngine: 'osrm',
        note:
          mode === 'motorcycle'
            ? 'Đang tính đường đi qua OSRM (hỗ trợ đường 1 chiều; bật Routing API cho TomTom key để có chế độ xe máy & kẹt xe thực tế).'
            : undefined,
      };
    }
  }

  return {
    coords: fallbackPoint,
    strategyUsed: 'geometric',
    routingEngine: 'geometric',
    note: 'Đang tạm dùng tâm cân bằng Minimax do máy chủ tuyến đường phản hồi chậm.',
  };
}

/**
 * Enriches top candidate venues with real road travel times & distances
 * using TomTom Matrix v2 (live traffic + motorbike rules) or OSRM fallback.
 */
export async function enrichVenuesWithTableDurations(
  participants: Participant[],
  venues: Venue[],
  midpoint: Coordinates,
  mode: TransportMode,
  tomtomApiKey?: string,
): Promise<Venue[]> {
  const validParticipants = participants.filter((p) => p.coords !== null);
  if (validParticipants.length < 2 || venues.length === 0) return venues;

  const origins = validParticipants.map((p) => p.coords!);

  // Prefer TomTom Matrix v2 (max 100 cells per sync call, e.g. 25 venues for 4 people)
  if (tomtomApiKey && tomtomApiKey.trim().length > 0) {
    const maxBatch = Math.min(venues.length, Math.max(1, Math.floor(100 / origins.length)));
    const targetVenues = venues.slice(0, maxBatch);
    const ttMatrix = await fetchTomTomMatrix(
      origins,
      targetVenues.map((v) => v.coords),
      mode,
      tomtomApiKey,
    );

    if (ttMatrix) {
      const enrichedTop = targetVenues.map((venue, vIdx) => {
        const legs: RouteLeg[] = validParticipants.map((participant, pIdx) => {
          const cell = ttMatrix[pIdx]?.[vIdx];
          if (cell) {
            return {
              participantId: participant.id,
              participantName: participant.name,
              color: participant.color,
              distanceMeters: Math.round(cell.distance),
              durationSeconds: Math.max(60, Math.round(cell.duration)),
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

      return [...enrichedTop, ...venues.slice(maxBatch)];
    }
  }

  // Fallback to OSRM Table (up to 36 venues across 2 batches)
  const batchSize = 18;
  const totalLimit = Math.min(venues.length, 36);
  const batches: Venue[][] = [];
  for (let start = 0; start < totalLimit; start += batchSize) {
    batches.push(venues.slice(start, Math.min(start + batchSize, totalLimit)));
  }

  try {
    const enrichedBatches = await Promise.all(
      batches.map(async (targetVenues) => {
        const matrix = await fetchOsrmMatrix(
          origins,
          targetVenues.map((v) => v.coords),
          mode,
        );
        if (!matrix) return targetVenues;

        return targetVenues.map((venue, vIdx) => {
          const legs: RouteLeg[] = validParticipants.map((participant, pIdx) => {
            const cell = matrix[pIdx]?.[vIdx];
            if (cell) {
              return {
                participantId: participant.id,
                participantName: participant.name,
                color: participant.color,
                distanceMeters: Math.round(cell.distance),
                durationSeconds: Math.max(60, Math.round(cell.duration)),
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
      }),
    );

    return [...enrichedBatches.flat(), ...venues.slice(totalLimit)];
  } catch {
    return venues;
  }
}

async function fetchSingleTomTomRoute(
  participant: Participant,
  venueCoords: Coordinates,
  mode: TransportMode,
  apiKey: string,
): Promise<RouteLeg | null> {
  const start = participant.coords!;
  const locations = `${start.lat.toFixed(6)},${start.lng.toFixed(6)}:${venueCoords.lat.toFixed(6)},${venueCoords.lng.toFixed(6)}`;

  const params = new URLSearchParams({
    key: apiKey.trim(),
    routeType: mode === 'foot' ? 'shortest' : 'fastest',
    travelMode: mode === 'foot' ? 'pedestrian' : mode === 'motorcycle' ? 'motorcycle' : 'car',
    traffic: 'false',
  });

  if (mode === 'motorcycle') {
    params.append('avoid', 'motorways');
    params.append('avoid', 'tollRoads');
  }

  try {
    const url = `https://api.tomtom.com/routing/1/calculateRoute/${locations}/json?${params.toString()}`;
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 7000);
    if (!res.ok) return null;

    const data = (await res.json()) as TomTomRouteResponse;
    const route = data.routes?.[0];
    const points = route?.legs?.[0]?.points;
    if (!route || !Array.isArray(points) || points.length < 2) return null;

    return {
      participantId: participant.id,
      participantName: participant.name,
      color: participant.color,
      distanceMeters: Math.round(route.summary.lengthInMeters),
      durationSeconds: Math.max(60, Math.round(route.summary.travelTimeInSeconds)),
      geometry: points.map((pt) => [pt.longitude, pt.latitude]),
      isEstimated: false,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches static road polylines from each participant to the selected venue.
 * Uses TomTom Calculate Route v1 (motorcycle + avoid motorways + live traffic + one-way)
 * when TomTom key is configured, falling back seamlessly to OSRM.
 */
export async function fetchStaticRoutesToVenue(
  participants: Participant[],
  venueCoords: Coordinates,
  mode: TransportMode,
  tomtomApiKey?: string,
): Promise<RouteLeg[]> {
  const validParticipants = participants.filter((p) => p.coords !== null);
  const profile = toOsrmProfile(mode);

  const tasks = validParticipants.map(async (participant): Promise<RouteLeg> => {
    // 1. Prefer TomTom Routing v1 (supports true motorcycle + avoid motorways + one-way + traffic)
    if (tomtomApiKey && tomtomApiKey.trim().length > 0) {
      const ttLeg = await fetchSingleTomTomRoute(participant, venueCoords, mode, tomtomApiKey);
      if (ttLeg) return ttLeg;
    }

    // 2. Fallback to OSRM Route API
    const start = participant.coords!;
    const coordStr = `${start.lng.toFixed(5)},${start.lat.toFixed(5)};${venueCoords.lng.toFixed(5)},${venueCoords.lat.toFixed(5)}`;
    const url = `${OSRM_BASE}/route/v1/${profile}/${coordStr}?overview=full&geometries=geojson`;

    try {
      const res = await fetchWithTimeout(url, {}, 6500);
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
