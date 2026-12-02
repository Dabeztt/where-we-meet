import type { Coordinates, Participant, TransportMode, Venue, VenueCategory } from '../types';
import { buildVenueMetrics, estimateLeg } from '../utils/fairness';
import { haversineMeters } from '../utils/geo';

interface TomTomPoiResult {
  id: string;
  dist?: number;
  position: {
    lat: number;
    lon: number;
  };
  address?: {
    freeformAddress?: string;
    streetName?: string;
    municipalitySubdivision?: string;
    municipality?: string;
  };
  poi?: {
    name?: string;
    phone?: string;
    url?: string;
    categories?: string[];
    categorySet?: Array<{ id: number }>;
  };
}

interface TomTomSearchResponse {
  results?: TomTomPoiResult[];
}

const tomtomCache = new Map<string, TomTomPoiResult[]>();

function classifyTomTomVenue(
  poi: NonNullable<TomTomPoiResult['poi']>,
  fallbackFilter: VenueCategory,
): {
  category: Exclude<VenueCategory, 'all'>;
  categoryLabel: string;
} {
  const name = (poi.name || '').toLowerCase();
  const categories = (poi.categories || []).map((c) => c.toLowerCase());
  const ids = new Set((poi.categorySet || []).map((c) => c.id));

  if (
    ids.has(9376005) ||
    categories.some((c) => c.includes('tea house') || c.includes('bubble tea')) ||
    name.includes('trà sữa') ||
    name.includes('milk tea') ||
    name.includes('gong cha') ||
    name.includes('phúc long') ||
    name.includes('katinat') ||
    name.includes('tocotoco') ||
    name.includes('mixue') ||
    name.includes('koi thé') ||
    name.includes('trà chanh') ||
    name.includes('tea house') ||
    name.includes('trà đào') ||
    name.includes('rau má') ||
    name.includes('nước ép')
  ) {
    return { category: 'drinks', categoryLabel: 'Trà & Đồ uống' };
  }

  if (
    ids.has(9376002) ||
    ids.has(9376006) ||
    categories.some(
      (c) =>
        c.includes('coffee') ||
        c.includes('café') ||
        c.includes('cafe') ||
        c.includes('cà phê'),
    ) ||
    name.includes('coffee') ||
    name.includes('cà phê') ||
    name.includes('ca phe') ||
    name.includes('cafe') ||
    name.includes('café') ||
    name.includes('highlands') ||
    name.includes('starbucks') ||
    name.includes('trung nguyên') ||
    name.includes('the coffee house') ||
    name.includes('passio') ||
    name.includes('roastery') ||
    name.includes('espresso') ||
    name.includes('cộng')
  ) {
    return { category: 'cafe', categoryLabel: 'Cà phê' };
  }

  if (
    ids.has(9376003) ||
    ids.has(9376007) ||
    ids.has(9379) ||
    categories.some((c) => c.includes('pub') || c.includes('bar') || c.includes('nightlife')) ||
    name.includes('nhậu') ||
    name.includes('beer') ||
    name.includes(' bia') ||
    name.includes('pub') ||
    name.includes('lounge') ||
    name.includes('cocktail')
  ) {
    return { category: 'bar', categoryLabel: 'Pub & Quán nhậu' };
  }

  if (ids.has(9376)) {
    return { category: 'cafe', categoryLabel: 'Cà phê' };
  }

  if (fallbackFilter === 'cafe') return { category: 'cafe', categoryLabel: 'Cà phê' };
  if (fallbackFilter === 'drinks') return { category: 'drinks', categoryLabel: 'Trà & Đồ uống' };
  if (fallbackFilter === 'bar') return { category: 'bar', categoryLabel: 'Pub & Quán nhậu' };

  return { category: 'food', categoryLabel: 'Ăn uống' };
}

function formatTomTomAddress(addr?: TomTomPoiResult['address']): string {
  if (!addr) return 'Khu vực quanh điểm hẹn';
  if (addr.freeformAddress) {
    return addr.freeformAddress.replace(/,\s*Việt Nam$/i, '').trim();
  }
  const parts = [addr.streetName, addr.municipalitySubdivision, addr.municipality].filter(Boolean);
  return parts.join(', ') || 'Khu vực quanh điểm hẹn';
}

async function fetchTomTomUrl(url: string): Promise<TomTomPoiResult[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7500);

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new Error('TomTom API Key không hợp lệ hoặc chưa bật quyền Search API.');
    }
    if (res.status === 429) {
      throw new Error('TomTom API Key đang vượt giới hạn tốc độ hoặc hạn mức trong ngày.');
    }
    if (!res.ok) {
      throw new Error(`TomTom Search API lỗi (${res.status}).`);
    }

    const data = (await res.json()) as TomTomSearchResponse;
    return Array.isArray(data.results) ? data.results : [];
  } finally {
    window.clearTimeout(timer);
  }
}

function buildNearbyUrl(
  center: Coordinates,
  radius: number,
  categorySet: string,
  apiKey: string,
  limit = 100,
): string {
  const params = new URLSearchParams({
    key: apiKey,
    lat: center.lat.toFixed(6),
    lon: center.lng.toFixed(6),
    radius: String(Math.min(50000, Math.max(200, radius))),
    limit: String(limit),
    language: 'vi-VN',
    categorySet,
  });
  return `https://api.tomtom.com/search/2/nearbySearch/.json?${params.toString()}`;
}

function buildPoiKeywordUrl(
  keyword: string,
  center: Coordinates,
  radius: number,
  apiKey: string,
  limit = 80,
): string {
  const params = new URLSearchParams({
    key: apiKey,
    lat: center.lat.toFixed(6),
    lon: center.lng.toFixed(6),
    radius: String(Math.min(50000, Math.max(200, radius))),
    limit: String(limit),
    countrySet: 'VN',
    language: 'vi-VN',
  });
  return `https://api.tomtom.com/search/2/poiSearch/${encodeURIComponent(keyword)}.json?${params.toString()}`;
}

/**
 * Computes two opposite offset sub-centers inside the circle so even 1-wave (4 calls)
 * spans the full diameter without extra sequential round-trips.
 */
function buildOppositeOffsets(center: Coordinates, radiusMeters: number): [Coordinates, Coordinates] {
  const offset = radiusMeters * 0.45;
  const latDeg = offset / 111320;
  const lngDeg = offset / (111320 * Math.cos((center.lat * Math.PI) / 180));
  return [
    { lat: center.lat + latDeg * 0.7, lng: center.lng + lngDeg * 0.7 },
    { lat: center.lat - latDeg * 0.7, lng: center.lng - lngDeg * 0.7 },
  ];
}

/**
 * Single-wave (<= 4 parallel calls, ~350ms total) TomTom venue search.
 * Covers cafes, tea/drinks, restaurants, and pubs evenly across the full radius circle.
 */
export async function fetchTomTomVenues(
  midpoint: Coordinates,
  radiusMeters: number,
  participants: Participant[],
  mode: TransportMode,
  apiKey: string,
  category: VenueCategory = 'all',
): Promise<Venue[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Chưa nhập TomTom API Key.');
  }

  const key = `${midpoint.lat.toFixed(3)},${midpoint.lng.toFixed(3)}:${radiusMeters}:${category}`;
  let results = tomtomCache.get(key);

  if (!results) {
    const [offsetA, offsetB] = buildOppositeOffsets(midpoint, radiusMeters);
    const subRadius = Math.round(radiusMeters * 0.68);
    let urls: string[];

    if (category === 'all') {
      urls = [
        buildNearbyUrl(midpoint, radiusMeters, '9376', cleanKey, 100),
        buildPoiKeywordUrl('coffee', midpoint, radiusMeters, cleanKey, 80),
        buildPoiKeywordUrl('trà sữa', midpoint, radiusMeters, cleanKey, 50),
        buildNearbyUrl(midpoint, radiusMeters, '7315', cleanKey, 80),
      ];
    } else if (category === 'cafe') {
      urls = [
        buildPoiKeywordUrl('coffee', midpoint, radiusMeters, cleanKey, 100),
        buildPoiKeywordUrl('cà phê', midpoint, radiusMeters, cleanKey, 100),
        buildNearbyUrl(offsetA, subRadius, '9376002,9376006,9376', cleanKey, 80),
        buildNearbyUrl(offsetB, subRadius, '9376002,9376006,9376', cleanKey, 80),
      ];
    } else if (category === 'drinks') {
      urls = [
        buildPoiKeywordUrl('trà sữa', midpoint, radiusMeters, cleanKey, 80),
        buildPoiKeywordUrl('tea', midpoint, radiusMeters, cleanKey, 80),
        buildNearbyUrl(midpoint, radiusMeters, '9376005,9376', cleanKey, 100),
      ];
    } else if (category === 'bar') {
      urls = [
        buildPoiKeywordUrl('pub', midpoint, radiusMeters, cleanKey, 60),
        buildPoiKeywordUrl('bar', midpoint, radiusMeters, cleanKey, 60),
        buildPoiKeywordUrl('bia', midpoint, radiusMeters, cleanKey, 60),
        buildNearbyUrl(midpoint, radiusMeters, '9376003,9376007,9379', cleanKey, 100),
      ];
    } else {
      urls =
        radiusMeters <= 600
          ? [buildNearbyUrl(midpoint, radiusMeters, '7315', cleanKey, 100)]
          : [
              buildNearbyUrl(midpoint, subRadius, '7315', cleanKey, 80),
              buildNearbyUrl(offsetA, subRadius, '7315', cleanKey, 80),
              buildNearbyUrl(offsetB, subRadius, '7315', cleanKey, 80),
            ];
    }

    const settled = await Promise.allSettled(urls.map((u) => fetchTomTomUrl(u)));
    const firstError = settled.find((s) => s.status === 'rejected') as
      | PromiseRejectedResult
      | undefined;

    const merged: TomTomPoiResult[] = [];
    for (const entry of settled) {
      if (entry.status === 'fulfilled') {
        merged.push(...entry.value);
      }
    }

    if (merged.length === 0 && firstError) {
      throw firstError.reason instanceof Error
        ? firstError.reason
        : new Error('Không thể tải dữ liệu quán từ TomTom.');
    }

    results = merged;
    tomtomCache.set(key, results);
  }

  const validParticipants = participants.filter((p) => p.coords !== null);
  const seenIds = new Set<string>();
  const seenNameSpot = new Set<string>();
  const venues: Venue[] = [];

  for (const item of results) {
    const poi = item.poi;
    if (!poi?.name || !item.position) continue;

    const coords: Coordinates = {
      lat: item.position.lat,
      lng: item.position.lon,
    };

    if (haversineMeters(coords, midpoint) > radiusMeters) continue;

    const dedupeKey = `${poi.name.trim().toLowerCase()}-${coords.lat.toFixed(4)}-${coords.lng.toFixed(4)}`;
    if (seenIds.has(item.id) || seenNameSpot.has(dedupeKey)) continue;
    seenIds.add(item.id);
    seenNameSpot.add(dedupeKey);

    const { category: mappedCat, categoryLabel } = classifyTomTomVenue(poi, category);
    const legs = validParticipants.map((p) => estimateLeg(p, coords, mode));

    venues.push({
      id: `tt-${item.id}`,
      name: poi.name.trim(),
      category: mappedCat,
      categoryLabel,
      address: formatTomTomAddress(item.address),
      coords,
      source: 'tomtom',
      phone: poi.phone,
      website: poi.url,
      metrics: buildVenueMetrics(legs, coords, midpoint),
    });
  }

  return venues;
}
