export interface Coordinates {
  lat: number;
  lng: number;
}

export interface Participant {
  id: string;
  name: string;
  address: string;
  coords: Coordinates | null;
  color: string;
}

export interface AddressSuggestion {
  id: string;
  label: string;
  secondary?: string;
  coords: Coordinates;
}

export type VenueCategory = 'all' | 'cafe' | 'food' | 'drinks' | 'bar';

export type TransportMode = 'motorcycle' | 'car' | 'foot';

export type MidpointStrategy = 'fair-route' | 'geometric';

export type VenueSortBy = 'fairness' | 'total-time' | 'distance';

export type DataSource = 'tomtom' | 'google';

export interface FilterState {
  category: VenueCategory;
  radiusMeters: number;
  transportMode: TransportMode;
  midpointStrategy: MidpointStrategy;
  sortBy: VenueSortBy;
}

export interface RouteLeg {
  participantId: string;
  participantName: string;
  color: string;
  distanceMeters: number;
  durationSeconds: number;
  geometry: [number, number][]; // [lng, lat][]
  isEstimated: boolean;
}

export interface VenueMetrics {
  fairnessScore: number; // 0-100
  totalDurationSeconds: number;
  maxDurationSeconds: number;
  minDurationSeconds: number;
  spreadSeconds: number;
  distanceToMidpointMeters: number;
  legs: RouteLeg[];
}

export interface Venue {
  id: string;
  name: string;
  category: Exclude<VenueCategory, 'all'>;
  categoryLabel: string;
  address: string;
  coords: Coordinates;
  source: DataSource;
  rating?: number;
  userRatingsTotal?: number;
  openNow?: boolean;
  openingHours?: string;
  cuisine?: string;
  website?: string;
  phone?: string;
  googleMapsUri?: string;
  metrics: VenueMetrics;
}

export interface MidpointResult {
  coords: Coordinates;
  strategyUsed: MidpointStrategy;
  routingEngine?: 'tomtom' | 'osrm' | 'geometric';
  note?: string;
}

export interface PresetGroup {
  id: string;
  label: string;
  city: string;
  participants: Array<{
    name: string;
    address: string;
    coords: Coordinates;
  }>;
}
