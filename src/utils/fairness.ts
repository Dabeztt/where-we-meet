import type { Coordinates, Participant, RouteLeg, TransportMode, VenueMetrics } from '../types';
import { haversineMeters } from './geo';

const ROAD_DETOUR_FACTOR = 1.28;
const AVG_SPEED_MPS: Record<TransportMode, number> = {
  driving: 7.2, // ~26 km/h urban Vietnam motorbike/car realistic speed
  foot: 1.32, // ~4.75 km/h walking speed
};

/**
 * Estimates road distance and travel time when live routing isn't available yet.
 */
export function estimateLeg(
  participant: Participant,
  target: Coordinates,
  mode: TransportMode,
): RouteLeg {
  const start = participant.coords ?? target;
  const straightMeters = haversineMeters(start, target);
  const distanceMeters = Math.round(straightMeters * ROAD_DETOUR_FACTOR);
  const durationSeconds = Math.max(60, Math.round(distanceMeters / AVG_SPEED_MPS[mode]));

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

/**
 * Computes fairness score (0-100) from travel durations of all participants.
 * Higher score = smaller spread and lower imbalance relative to average travel time.
 */
export function computeFairnessScore(durationsSeconds: number[]): number {
  if (durationsSeconds.length <= 1) return 100;

  const min = Math.min(...durationsSeconds);
  const max = Math.max(...durationsSeconds);
  const avg = durationsSeconds.reduce((s, v) => s + v, 0) / durationsSeconds.length;

  if (avg <= 1) return 100;

  const spread = max - min;
  const variance =
    durationsSeconds.reduce((sum, d) => sum + Math.pow(d - avg, 2), 0) / durationsSeconds.length;
  const stdDev = Math.sqrt(variance);

  // Combine relative standard deviation and absolute spread penalty
  const relativePenalty = (stdDev / avg) * 65;
  const absoluteSpreadPenalty = Math.min(35, (spread / 60) * 1.4);

  const raw = 100 - relativePenalty - absoluteSpreadPenalty;
  return Math.round(Math.max(15, Math.min(100, raw)));
}

export function buildVenueMetrics(
  legs: RouteLeg[],
  venueCoords: Coordinates,
  midpointCoords: Coordinates,
): VenueMetrics {
  const durations = legs.map((l) => l.durationSeconds);
  const totalDurationSeconds = durations.reduce((s, d) => s + d, 0);
  const minDurationSeconds = durations.length ? Math.min(...durations) : 0;
  const maxDurationSeconds = durations.length ? Math.max(...durations) : 0;
  const spreadSeconds = maxDurationSeconds - minDurationSeconds;

  return {
    fairnessScore: computeFairnessScore(durations),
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
