import type { Coordinates, Participant, RouteLeg, TransportMode, VenueMetrics } from '../types';
import { haversineMeters } from './geo';

const ROAD_DETOUR_FACTOR = 1.28;
const AVG_SPEED_MPS: Record<TransportMode, number> = {
  motorcycle: 7.4, // ~26.5 km/h realistic Vietnam urban motorbike speed
  car: 6.2, // ~22.3 km/h realistic Vietnam urban car speed
  foot: 1.32, // ~4.75 km/h walking speed
};

/**
 * Estimates road distance and travel time before live routing completes.
 */
export function estimateLeg(
  participant: Participant,
  target: Coordinates,
  mode: TransportMode,
): RouteLeg {
  const start = participant.coords ?? target;
  const speed = AVG_SPEED_MPS[mode] ?? AVG_SPEED_MPS.motorcycle;
  const straightMeters = haversineMeters(start, target);
  const distanceMeters = Math.round(straightMeters * ROAD_DETOUR_FACTOR);
  const durationSeconds = Math.max(60, Math.round(distanceMeters / speed));

  return {
    participantId: participant.id,
    participantName: participant.name,
    color: participant.color,
    distanceMeters,
    durationSeconds,
    geometry: [
      [start.lng, start.lat],
      [target.lng, target.lat],
    ],
    isEstimated: true,
  };
}

function imbalancePenalty(values: number[], absoluteUnitScale: number): number {
  if (values.length <= 1) return 0;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const avg = values.reduce((s, v) => s + v, 0) / values.length;
  if (avg <= 1e-6) return 0;

  const spread = max - min;
  const variance = values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / values.length;
  const stdDev = Math.sqrt(variance);

  const relativePenalty = (stdDev / avg) * 58;
  const absolutePenalty = Math.min(35, (spread / absoluteUnitScale) * 1.4);
  return relativePenalty + absolutePenalty;
}

/**
 * Unified Fairness Score (0-100) accounting for travel time and (when supplied) road distance.
 * Matches the midpoint optimizer so rankings and midpoint selection always agree.
 */
export function computeFairnessScore(
  durationsSeconds: number[],
  distancesMeters?: number[],
): number {
  if (durationsSeconds.length <= 1) return 100;

  const timePenalty = imbalancePenalty(durationsSeconds, 60); // 1 min scale

  let combinedPenalty = timePenalty;
  if (distancesMeters && distancesMeters.length === durationsSeconds.length) {
    // 450m ~ 1 min urban travel; blend 55% time fairness + 45% distance fairness
    const distPenalty = imbalancePenalty(distancesMeters, 450);
    combinedPenalty = timePenalty * 0.55 + distPenalty * 0.45;
  }

  return Math.round(Math.max(15, Math.min(100, 100 - combinedPenalty)));
}

export function buildVenueMetrics(
  legs: RouteLeg[],
  venueCoords: Coordinates,
  midpointCoords: Coordinates,
): VenueMetrics {
  const durations = legs.map((l) => l.durationSeconds);
  const distances = legs.map((l) => l.distanceMeters);
  const totalDurationSeconds = durations.reduce((s, d) => s + d, 0);
  const minDurationSeconds = durations.length ? Math.min(...durations) : 0;
  const maxDurationSeconds = durations.length ? Math.max(...durations) : 0;
  const spreadSeconds = maxDurationSeconds - minDurationSeconds;

  return {
    fairnessScore: computeFairnessScore(durations, distances),
    totalDurationSeconds,
    maxDurationSeconds,
    minDurationSeconds,
    spreadSeconds,
    distanceToMidpointMeters: Math.round(haversineMeters(venueCoords, midpointCoords)),
    legs,
  };
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) {
    return `${mins} phút`;
  }
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}g ${m}p` : `${h} giờ`;
}

export function getFairnessLabel(score: number): {
  label: string;
  tone: 'mint' | 'butter' | 'peach';
} {
  if (score >= 82) return { label: 'Rất công bằng', tone: 'mint' };
  if (score >= 65) return { label: 'Khá cân bằng', tone: 'butter' };
  return { label: 'Hơi lệch nhẹ', tone: 'peach' };
}

export function buildGoogleMapsPlaceUrl(
  name: string,
  coords: Coordinates,
  directUri?: string,
): string {
  if (directUri) return directUri;
  const query = encodeURIComponent(`${name} ${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function buildGoogleMapsNearbyUrl(category: string, coords: Coordinates): string {
  const keywordMap: Record<string, string> = {
    all: 'cafe restaurant',
    cafe: 'cafe coffee',
    food: 'restaurant ăn uống',
    drinks: 'trà sữa đồ uống',
    bar: 'pub bar quán nhậu',
  };
  const kw = encodeURIComponent(keywordMap[category] ?? 'cafe');
  return `https://www.google.com/maps/search/${kw}/@${coords.lat.toFixed(5)},${coords.lng.toFixed(5)},15z`;
}
