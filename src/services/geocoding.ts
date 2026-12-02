import type { AddressSuggestion, Coordinates } from '../types';

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_id?: number;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    suburb?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
  };
}

interface NominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  name?: string;
}

function parseDirectCoordinates(query: string): AddressSuggestion | null {
  const match = query.trim().match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (Number.isNaN(lat) || Number.isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return null;
  }
  return {
    id: `coord-${lat}-${lng}`,
    label: `Tọa độ ${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    secondary: 'Dùng trực tiếp tọa độ đã nhập',
    coords: { lat, lng },
  };
}

function formatPhotonLabel(p: PhotonFeature['properties']): { label: string; secondary: string } {
  const streetPart = [p.housenumber, p.street].filter(Boolean).join(' ');
  const primary = p.name || streetPart || p.district || p.city || 'Địa điểm';
  const secondaryParts = [
    p.name && streetPart ? streetPart : '',
    p.suburb,
    p.district,
    p.county,
    p.city || p.state,
  ].filter((part, index, arr) => Boolean(part) && part !== primary && arr.indexOf(part) === index);

  return {
    label: primary,
    secondary: secondaryParts.slice(0, 3).join(', '),
  };
}

async function searchWithPhoton(
  query: string,
  bias: Coordinates | null,
  signal?: AbortSignal,
): Promise<AddressSuggestion[]> {
  const params = new URLSearchParams({
    q: query,
    limit: '6',
    lang: 'default',
  });

  const focus = bias ?? { lat: 10.7769, lng: 106.7009 };
  params.set('lat', focus.lat.toFixed(4));
  params.set('lon', focus.lng.toFixed(4));

  const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
    signal,
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) throw new Error(`Photon error ${res.status}`);
  const data = (await res.json()) as { features?: PhotonFeature[] };
  if (!Array.isArray(data.features)) return [];

  return data.features.map((f, idx) => {
    const { label, secondary } = formatPhotonLabel(f.properties);
    const [lng, lat] = f.geometry.coordinates;
    return {
      id: `photon-${f.properties.osm_id ?? idx}-${lat.toFixed(4)}`,
      label,
      secondary,
      coords: { lat, lng },
    };
  });
}

async function searchWithNominatim(
  query: string,
  signal?: AbortSignal,
): Promise<AddressSuggestion[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    addressdetails: '1',
    countrycodes: 'vn',
    limit: '6',
    'accept-language': 'vi',
  });

  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    signal,
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) throw new Error(`Nominatim error ${res.status}`);
  const items = (await res.json()) as NominatimItem[];
  if (!Array.isArray(items)) return [];

  return items.map((item) => {
    const parts = item.display_name.split(',').map((s) => s.trim());
    const label = item.name || parts[0] || item.display_name;
    const secondary = parts.slice(1, 4).join(', ');
    return {
      id: `nom-${item.place_id}`,
      label,
      secondary,
      coords: {
        lat: Number(item.lat),
        lng: Number(item.lon),
      },
    };
  });
}

export async function searchAddress(
  query: string,
  bias: Coordinates | null = null,
  signal?: AbortSignal,
): Promise<AddressSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const direct = parseDirectCoordinates(trimmed);
  if (direct) return [direct];

  // Photon is faster (~200ms) and has permissive CORS; fallback to Nominatim if empty
  try {
    const photonResults = await searchWithPhoton(trimmed, bias, signal);
    if (photonResults.length > 0) {
      return photonResults;
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
  }

  try {
    return await searchWithNominatim(trimmed, signal);
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    return [];
  }
}

export async function reverseGeocode(coords: Coordinates): Promise<string> {
  const fallback = `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;

  // Try Photon reverse first (~180ms)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://photon.komoot.io/reverse?lat=${coords.lat.toFixed(6)}&lon=${coords.lng.toFixed(6)}`,
      { signal: controller.signal, headers: { Accept: 'application/json' } },
    );
    window.clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const first = data.features?.[0]?.properties;
      if (first) {
        const { label, secondary } = formatPhotonLabel(first);
        return secondary ? `${label}, ${secondary}` : label;
      }
    }
  } catch {
    // Fall through to Nominatim
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const params = new URLSearchParams({
      lat: coords.lat.toFixed(6),
      lon: coords.lng.toFixed(6),
      format: 'jsonv2',
      'accept-language': 'vi',
    });

    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timer);

    if (!res.ok) return fallback;
    const data = (await res.json()) as NominatimItem;
    if (!data.display_name) return fallback;

    const parts = data.display_name.split(',').map((s) => s.trim());
    return parts.slice(0, 3).join(', ') || fallback;
  } catch {
    return fallback;
  }
}
