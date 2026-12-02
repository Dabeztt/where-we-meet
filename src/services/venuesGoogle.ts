import type { Coordinates, Participant, TransportMode, Venue, VenueCategory } from '../types';
import { buildVenueMetrics, estimateLeg } from '../utils/fairness';

interface GoogleLatLngLike {
  lat: () => number;
  lng: () => number;
}

interface GooglePlaceNewResult {
  id?: string;
  displayName?: string;
  formattedAddress?: string;
  location?: GoogleLatLngLike;
  primaryType?: string;
  types?: string[];
  rating?: number;
  userRatingCount?: number;
  googleMapsURI?: string;
  regularOpeningHours?: {
    weekdayDescriptions?: string[];
  };
  isOpen?: () => Promise<boolean | undefined>;
}

interface GooglePlacesLibrary {
  Place?: {
    searchNearby: (request: Record<string, unknown>) => Promise<{
      places: GooglePlaceNewResult[];
    }>;
  };
  SearchNearbyRankPreference?: {
    POPULARITY: string;
    DISTANCE: string;
  };
}

declare global {
  interface Window {
    google?: {
      maps?: {
        importLibrary: (name: string) => Promise<unknown>;
        LatLng: new (lat: number, lng: number) => unknown;
      };
    };
  }
}

let loadedKey: string | null = null;
let loadingPromise: Promise<void> | null = null;
const googlePlacesCache = new Map<string, GooglePlaceNewResult[]>();

export function loadGoogleMapsJs(apiKey: string): Promise<void> {
  if (window.google?.maps?.importLibrary && loadedKey === apiKey) {
    return Promise.resolve();
  }
  if (loadingPromise && loadedKey === apiKey) {
    return loadingPromise;
  }

  loadedKey = apiKey;
  loadingPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[data-google-places="true"]');
    if (existing) existing.remove();

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&language=vi&region=VN&loading=async`;
    script.async = true;
    script.defer = true;
    script.dataset.googlePlaces = 'true';

    script.onload = () => {
      if (window.google?.maps?.importLibrary) {
        resolve();
      } else {
        reject(new Error('Không thể khởi tạo Google Maps JavaScript SDK.'));
      }
    };
    script.onerror = () =>
      reject(new Error('Google Maps API Key không hợp lệ hoặc bị giới hạn domain.'));

    document.head.appendChild(script);
  });

  return loadingPromise;
}

function getIncludedTypesForCategory(category: VenueCategory): string[] {
  switch (category) {
    case 'cafe':
      return ['cafe', 'coffee_shop', 'bakery'];
    case 'food':
      return ['restaurant', 'vietnamese_restaurant', 'fast_food_restaurant', 'noodle_shop'];
    case 'drinks':
      return ['tea_house', 'juice_shop', 'ice_cream_shop', 'cafe'];
    case 'bar':
      return ['bar', 'pub', 'wine_bar'];
    default:
      return ['cafe', 'coffee_shop', 'tea_house', 'restaurant', 'bar', 'pub'];
  }
}

function mapGoogleCategory(
  primaryType = '',
  types: string[] = [],
  name = '',
): {
  category: Exclude<VenueCategory, 'all'>;
  categoryLabel: string;
} {
  const lower = name.toLowerCase();
  const pt = primaryType.toLowerCase();
  const allTypes = [pt, ...types.map((t) => t.toLowerCase())];

  if (
    allTypes.some((t) => t === 'bar' || t === 'pub' || t === 'wine_bar' || t === 'night_club') ||
    lower.includes('pub') ||
    lower.includes('nhậu')
  ) {
    return { category: 'bar', categoryLabel: 'Pub & Quán nhậu' };
  }

  if (
    allTypes.some((t) => t === 'tea_house' || t === 'juice_shop') ||
    lower.includes('trà sữa') ||
    lower.includes('milk tea') ||
    lower.includes('phúc long') ||
    lower.includes('katinat') ||
    lower.includes('gong cha') ||
    lower.includes('mixue')
  ) {
    return { category: 'drinks', categoryLabel: 'Trà & Đồ uống' };
  }

  if (
    allTypes.some((t) => t === 'cafe' || t === 'coffee_shop' || t === 'bakery') ||
    lower.includes('coffee') ||
    lower.includes('cà phê') ||
    lower.includes('cafe')
  ) {
    return { category: 'cafe', categoryLabel: 'Cà phê' };
  }

  return { category: 'food', categoryLabel: 'Ăn uống' };
}

/**
 * Fetches nearby venues using Google Maps Places API (New) — Place.searchNearby.
 * Uses a single API call with strict FieldMask + in-memory caching to stay well inside free tier.
 */
export async function fetchGooglePlacesVenues(
  midpoint: Coordinates,
  radiusMeters: number,
  participants: Participant[],
  mode: TransportMode,
  apiKey: string,
  category: VenueCategory = 'all',
): Promise<Venue[]> {
  await loadGoogleMapsJs(apiKey);

  const maps = window.google?.maps;
  if (!maps?.importLibrary) {
    throw new Error('Google Maps JS SDK chưa sẵn sàng.');
  }

  const placesLib = (await maps.importLibrary('places')) as GooglePlacesLibrary;
  if (!placesLib?.Place?.searchNearby) {
    throw new Error('Places API (New) chưa được bật cho API Key này trong Google Cloud Console.');
  }

  const key = `${midpoint.lat.toFixed(3)},${midpoint.lng.toFixed(3)}:${radiusMeters}:${category}`;
  let places = googlePlacesCache.get(key);

  if (!places) {
    const request: Record<string, unknown> = {
      fields: [
        'id',
        'displayName',
        'formattedAddress',
        'location',
        'primaryType',
        'types',
        'rating',
        'userRatingCount',
        'googleMapsURI',
        'regularOpeningHours',
      ],
      locationRestriction: {
        center: { lat: midpoint.lat, lng: midpoint.lng },
        radius: Math.min(50000, Math.max(200, radiusMeters)),
      },
      includedPrimaryTypes: getIncludedTypesForCategory(category),
      maxResultCount: 20,
      rankPreference: placesLib.SearchNearbyRankPreference?.POPULARITY ?? 'POPULARITY',
    };

    const response = await placesLib.Place.searchNearby(request);
    places = Array.isArray(response?.places) ? response.places : [];
    googlePlacesCache.set(key, places);
  }

  const validParticipants = participants.filter((p) => p.coords !== null);
  const venues: Venue[] = [];

  for (const place of places) {
    if (!place.displayName || !place.location) continue;

    const coords: Coordinates = {
      lat: place.location.lat(),
      lng: place.location.lng(),
    };
    const { category: mappedCat, categoryLabel } = mapGoogleCategory(
      place.primaryType,
      place.types,
      place.displayName,
    );
    const legs = validParticipants.map((p) => estimateLeg(p, coords, mode));

    venues.push({
      id: `g-${place.id ?? `${coords.lat.toFixed(5)}-${coords.lng.toFixed(5)}`}`,
      name: place.displayName,
      category: mappedCat,
      categoryLabel,
      address: place.formattedAddress || 'Khu vực quanh điểm hẹn',
      coords,
      source: 'google',
      rating: typeof place.rating === 'number' ? place.rating : undefined,
      userRatingsTotal:
        typeof place.userRatingCount === 'number' ? place.userRatingCount : undefined,
      googleMapsUri: place.googleMapsURI,
      metrics: buildVenueMetrics(legs, coords, midpoint),
    });
  }

  return venues;
}
