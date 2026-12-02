import type { Coordinates, Participant, TransportMode, Venue, VenueCategory } from '../types';
import { buildVenueMetrics, estimateLeg } from '../utils/fairness';
import { haversineMeters } from '../utils/geo';

interface NominatimPlace {
  place_id: number;
  osm_type?: string;
  osm_id?: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  category?: string;
  type?: string;
  extratags?: Record<string, string>;
}

interface PhotonPoiFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_type?: string;
    osm_id?: number;
    osm_value?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    suburb?: string;
    district?: string;
    county?: string;
    city?: string;
  };
}

interface RawPlaceRecord {
  id: string;
  name: string;
  coords: Coordinates;
  address: string;
  category: Exclude<VenueCategory, 'all'>;
  categoryLabel: string;
  openingHours?: string;
  cuisine?: string;
}

const placesCache = new Map<string, RawPlaceRecord[]>();

function cacheKey(center: Coordinates, radiusMeters: number): string {
  return `${center.lat.toFixed(3)},${center.lng.toFixed(3)}:${radiusMeters}`;
}

function computeBoundingBox(center: Coordinates, radiusMeters: number) {
  const pad = radiusMeters * 1.15;
  const latDelta = pad / 111320;
  const lngDelta = pad / (111320 * Math.cos((center.lat * Math.PI) / 180));

  return {
    minLng: center.lng - lngDelta,
    minLat: center.lat - latDelta,
    maxLng: center.lng + lngDelta,
    maxLat: center.lat + latDelta,
  };
}

function classifyFromTagAndName(
  osmValue: string,
  name: string,
  cuisine = '',
): {
  category: Exclude<VenueCategory, 'all'>;
  categoryLabel: string;
} {
  const val = osmValue.toLowerCase();
  const lower = name.toLowerCase();
  const cuis = cuisine.toLowerCase();

  if (
    val === 'pub' ||
    val === 'bar' ||
    val === 'biergarten' ||
    lower.includes('nhậu') ||
    lower.includes('beer') ||
    lower.includes(' bia') ||
    lower.includes('pub') ||
    lower.includes('lounge')
  ) {
    return { category: 'bar', categoryLabel: 'Pub & Quán nhậu' };
  }

  if (
    val === 'tea' ||
    val === 'beverages' ||
    cuis.includes('bubble_tea') ||
    cuis.includes('tea') ||
    lower.includes('trà sữa') ||
    lower.includes('milk tea') ||
    lower.includes('gong cha') ||
    lower.includes('phúc long') ||
    lower.includes('katinat') ||
    lower.includes('tocotoco') ||
    lower.includes('mixue') ||
    lower.includes('koi thé') ||
    lower.includes('trà chanh') ||
    lower.includes('tea house')
  ) {
    return { category: 'drinks', categoryLabel: 'Trà & Đồ uống' };
  }

  if (
    val === 'cafe' ||
    val === 'coffee' ||
    val === 'bakery' ||
    lower.includes('coffee') ||
    lower.includes('cà phê') ||
    lower.includes('cafe') ||
    lower.includes('highlands') ||
    lower.includes('starbucks') ||
    lower.includes('trung nguyên') ||
    lower.includes('roastery') ||
    lower.includes('marou')
  ) {
    return { category: 'cafe', categoryLabel: 'Cà phê' };
  }

  return {
    category: 'food',
    categoryLabel: val === 'fast_food' ? 'Ăn nhanh' : 'Ăn uống',
  };
}

function formatNominatimAddress(item: NominatimPlace): string {
  const parts = item.display_name
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const withoutName =
    item.name && parts[0]?.toLowerCase() === item.name.toLowerCase() ? parts.slice(1) : parts;
  return withoutName.slice(0, 3).join(', ') || 'Khu vực quanh điểm hẹn';
}

function formatPhotonAddress(p: PhotonPoiFeature['properties']): string {
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const parts = [street, p.suburb, p.district, p.county, p.city].filter(
    (part, i, arr) => Boolean(part) && arr.indexOf(part) === i,
  );
  return parts.slice(0, 3).join(', ') || 'Khu vực quanh điểm hẹn';
}

async function queryNominatimCategory(
  query: string,
  viewbox: string,
  center: Coordinates,
  radiusMeters: number,
  defaultCategory: Exclude<VenueCategory, 'all'>,
): Promise<RawPlaceRecord[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7500);

  try {
    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      bounded: '1',
      viewbox,
      limit: '20',
      extratags: '1',
      'accept-language': 'vi',
    });

    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return [];

    const items = (await res.json()) as NominatimPlace[];
    if (!Array.isArray(items)) return [];

    const records: RawPlaceRecord[] = [];
    for (const item of items) {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (Number.isNaN(lat) || Number.isNaN(lng)) continue;

      const coords: Coordinates = { lat, lng };
      if (haversineMeters(coords, center) > radiusMeters) continue;

      const rawName = (item.name || item.display_name.split(',')[0] || '').trim();
      if (!rawName) continue;

      const classified = classifyFromTagAndName(
        item.type || defaultCategory,
        rawName,
        item.extratags?.cuisine || '',
      );

      records.push({
        id: `osm-${item.osm_type ?? 'n'}-${item.osm_id ?? item.place_id}`,
        name: rawName,
        coords,
        address: formatNominatimAddress(item),
        category: classified.category,
        categoryLabel: classified.categoryLabel,
        openingHours: item.extratags?.opening_hours,
        cuisine: item.extratags?.cuisine
          ? item.extratags.cuisine.replace(/;/g, ', ').replace(/_/g, ' ')
          : undefined,
      });
    }

    return records;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

async function queryPhotonCategory(
  url: string,
  center: Coordinates,
  radiusMeters: number,
): Promise<RawPlaceRecord[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { features?: PhotonPoiFeature[] };
    if (!Array.isArray(data.features)) return [];

    const allowedValues = new Set([
      'cafe',
      'restaurant',
      'fast_food',
      'food_court',
      'bar',
      'pub',
      'biergarten',
      'ice_cream',
      'tea',
      'coffee',
      'bakery',
      'beverages',
    ]);

    const records: RawPlaceRecord[] = [];
    for (const f of data.features) {
      const p = f.properties;
      if (!p?.name) continue;
      const val = (p.osm_value || '').toLowerCase();
      const lower = p.name.toLowerCase();
      const isMatch =
        allowedValues.has(val) ||
        lower.includes('trà sữa') ||
        lower.includes('coffee') ||
        lower.includes('cà phê') ||
        lower.includes('cafe');
      if (!isMatch) continue;

      const [lng, lat] = f.geometry.coordinates;
      const coords: Coordinates = { lat, lng };
      if (haversineMeters(coords, center) > radiusMeters) continue;

      const classified = classifyFromTagAndName(val, p.name);
      records.push({
        id: `osm-${p.osm_type ?? 'n'}-${p.osm_id ?? `${lat.toFixed(4)}-${lng.toFixed(4)}`}`,
        name: p.name.trim(),
        coords,
        address: formatPhotonAddress(p),
        category: classified.category,
        categoryLabel: classified.categoryLabel,
      });
    }
    return records;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

function deduplicatePlaces(records: RawPlaceRecord[]): RawPlaceRecord[] {
  const seenIds = new Set<string>();
  const seenNameSpot = new Set<string>();
  const unique: RawPlaceRecord[] = [];

  for (const item of records) {
    const spotKey = `${item.name.toLowerCase()}-${item.coords.lat.toFixed(4)}-${item.coords.lng.toFixed(4)}`;
    if (seenIds.has(item.id) || seenNameSpot.has(spotKey)) continue;
    seenIds.add(item.id);
    seenNameSpot.add(spotKey);
    unique.push(item);
  }

  return unique;
}

/**
 * Dual-engine free venue finder:
 * - Nominatim bounded viewbox (cafes, restaurants, bars) — rich local Vietnamese POIs, CORS:*
 * - Photon bbox (milk tea / drinks + extra coffee) — fast ~200ms supplement, CORS:*
 * Runs across two independent OSM hosts so results arrive reliably in ~1.5s without Overpass 502s.
 */
export async function fetchOverpassVenues(
  midpoint: Coordinates,
  radiusMeters: number,
  participants: Participant[],
  mode: TransportMode,
): Promise<Venue[]> {
  const key = cacheKey(midpoint, radiusMeters);
  let records = placesCache.get(key);

  if (!records) {
    const { minLng, minLat, maxLng, maxLat } = computeBoundingBox(midpoint, radiusMeters);
    // Nominatim viewbox order: left,top,right,bottom (minLng,maxLat,maxLng,minLat)
    const nomViewbox = `${minLng.toFixed(5)},${maxLat.toFixed(5)},${maxLng.toFixed(5)},${minLat.toFixed(5)}`;
    // Photon bbox order: minLng,minLat,maxLng,maxLat
    const photonBbox = `${minLng.toFixed(4)},${minLat.toFixed(4)},${maxLng.toFixed(4)},${maxLat.toFixed(4)}`;
    const photonBase = `https://photon.komoot.io/api/?bbox=${photonBbox}&lat=${midpoint.lat.toFixed(5)}&lon=${midpoint.lng.toFixed(5)}`;

    // Run Nominatim & Photon concurrently (separate servers, gentle request count)
    const [nomCafes, nomFood, photonDrinks, photonCafes] = await Promise.all([
      queryNominatimCategory('cafe', nomViewbox, midpoint, radiusMeters, 'cafe'),
      queryNominatimCategory('restaurant', nomViewbox, midpoint, radiusMeters, 'food'),
      queryPhotonCategory(
        `${photonBase}&q=${encodeURIComponent('trà sữa')}&limit=12`,
        midpoint,
        radiusMeters,
      ),
      queryPhotonCategory(
        `${photonBase}&q=${encodeURIComponent('cà phê')}&osm_tag=amenity:cafe&limit=12`,
        midpoint,
        radiusMeters,
      ),
    ]);

    // Fetch bars/pubs in a light follow-up so we stay polite to Nominatim's concurrency limits
    const nomBars = await queryNominatimCategory('pub', nomViewbox, midpoint, radiusMeters, 'bar');

    records = deduplicatePlaces([
      ...nomCafes,
      ...nomFood,
      ...photonDrinks,
      ...photonCafes,
      ...nomBars,
    ]);

    if (records.length > 0) {
      placesCache.set(key, records);
    }
  }

  const validParticipants = participants.filter((p) => p.coords !== null);

  return records.map((item) => {
    const legs = validParticipants.map((p) => estimateLeg(p, item.coords, mode));
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      categoryLabel: item.categoryLabel,
      address: item.address,
      coords: item.coords,
      source: 'osm',
      openingHours: item.openingHours,
      cuisine: item.cuisine,
      metrics: buildVenueMetrics(legs, item.coords, midpoint),
    };
  });
}
