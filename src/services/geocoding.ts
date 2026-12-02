import type { AddressSuggestion, Coordinates } from '../types';

interface TomTomSearchResult {
  id: string;
  position: { lat: number; lon: number };
  poi?: { name?: string };
  address?: {
    freeformAddress?: string;
    streetName?: string;
    municipalitySubdivision?: string;
    municipality?: string;
  };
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

export async function searchAddress(
  query: string,
  bias: Coordinates | null = null,
  signal?: AbortSignal,
  tomtomApiKey?: string,
): Promise<AddressSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const direct = parseDirectCoordinates(trimmed);
  if (direct) return [direct];

  const cleanKey = tomtomApiKey?.trim();
  if (!cleanKey) return [];

  const focus = bias ?? { lat: 10.7769, lng: 106.7009 };
  const params = new URLSearchParams({
    key: cleanKey,
    typeahead: 'true',
    limit: '6',
    countrySet: 'VN',
    language: 'vi-VN',
    lat: focus.lat.toFixed(5),
    lon: focus.lng.toFixed(5),
  });

  try {
    const url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(trimmed)}.json?${params.toString()}`;
    const res = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) return [];
    const data = (await res.json()) as { results?: TomTomSearchResult[] };
    if (!Array.isArray(data.results)) return [];

    return data.results.map((item) => {
      const cleanFreeform = (item.address?.freeformAddress || '')
        .replace(/,\s*Việt Nam$/i, '')
        .trim();
      const label = item.poi?.name || cleanFreeform.split(',')[0] || cleanFreeform || 'Địa điểm';
      const secondary = item.poi?.name
        ? cleanFreeform
        : cleanFreeform.split(',').slice(1).join(',').trim();

      return {
        id: `tt-${item.id}`,
        label,
        secondary,
        coords: {
          lat: item.position.lat,
          lng: item.position.lon,
        },
      };
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    return [];
  }
}

export async function reverseGeocode(coords: Coordinates, tomtomApiKey?: string): Promise<string> {
  const fallback = `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
  const cleanKey = tomtomApiKey?.trim();
  if (!cleanKey) return fallback;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const url = `https://api.tomtom.com/search/2/reverseGeocode/${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}.json?key=${encodeURIComponent(cleanKey)}&language=vi-VN`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timer);

    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      addresses?: Array<{ address?: { freeformAddress?: string } }>;
    };
    const addr = data.addresses?.[0]?.address?.freeformAddress;
    return addr ? addr.replace(/,\s*Việt Nam$/i, '').trim() : fallback;
  } catch {
    return fallback;
  }
}
