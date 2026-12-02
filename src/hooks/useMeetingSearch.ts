import { useCallback, useMemo, useRef, useState } from 'react';
import type {
  DataSource,
  FilterState,
  MidpointResult,
  MidpointStrategy,
  Participant,
  RouteLeg,
  TransportMode,
  Venue,
} from '../types';
import {
  enrichVenuesWithTableDurations,
  fetchStaticRoutesToVenue,
  findOptimalMidpoint,
} from '../services/routing';
import { fetchTomTomVenues } from '../services/venuesTomTom';
import { fetchGooglePlacesVenues } from '../services/venuesGoogle';
import { buildVenueMetrics } from '../utils/fairness';

export interface SearchOptions {
  dataSource: DataSource;
  tomtomApiKey: string;
  googleApiKey: string;
  preselectVenueId?: string | null;
}

function buildMidpointKey(
  participants: Participant[],
  strategy: MidpointStrategy,
  mode: TransportMode,
  hasTomTomKey: boolean,
): string {
  const coordsSig = participants
    .filter((p) => p.coords !== null)
    .map((p) => `${p.coords!.lat.toFixed(5)},${p.coords!.lng.toFixed(5)}`)
    .sort()
    .join('|');
  return `${coordsSig}::${strategy}::${mode}::${hasTomTomKey ? 'tt' : 'osrm'}`;
}

export function useMeetingSearch(filters: FilterState, participants: Participant[]) {
  const [midpoint, setMidpoint] = useState<MidpointResult | null>(null);
  const [rawVenues, setRawVenues] = useState<Venue[]>([]);
  const [selectedVenueId, setSelectedVenueId] = useState<string | null>(null);
  const [activeRoutes, setActiveRoutes] = useState<RouteLeg[]>([]);
  const [isLoadingSearch, setIsLoadingSearch] = useState(false);
  const [isLoadingRoutes, setIsLoadingRoutes] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const searchSequenceRef = useRef(0);
  const routeSequenceRef = useRef(0);
  const midpointCacheRef = useRef<{ key: string; result: MidpointResult } | null>(null);
  const exactLoadedVenueIdsRef = useRef<Set<string>>(new Set());

  const loadRoutesForVenue = useCallback(
    async (
      venue: Venue,
      targetParticipants: Participant[],
      mode = filters.transportMode,
      tomtomApiKey?: string,
    ) => {
      const seq = ++routeSequenceRef.current;
      setSelectedVenueId(venue.id);
      setIsLoadingRoutes(true);
      setActiveRoutes([]);

      try {
        const legs = await fetchStaticRoutesToVenue(
          targetParticipants,
          venue.coords,
          mode,
          tomtomApiKey,
        );
        if (seq !== routeSequenceRef.current) return;

        setActiveRoutes(legs);
        exactLoadedVenueIdsRef.current.add(venue.id);

        setRawVenues((prev) =>
          prev.map((item) =>
            item.id === venue.id
              ? {
                  ...item,
                  metrics: buildVenueMetrics(
                    legs,
                    item.coords,
                    midpoint?.coords ?? item.coords,
                  ),
                }
              : item,
          ),
        );
      } finally {
        if (seq === routeSequenceRef.current) {
          setIsLoadingRoutes(false);
        }
      }
    },
    [filters.transportMode, midpoint?.coords],
  );

  const runSearch = useCallback(
    async (
      targetParticipants: Participant[],
      overrideFilters?: FilterState,
      options?: SearchOptions,
    ) => {
      const activeFilters = overrideFilters ?? filters;
      const valid = targetParticipants.filter((p) => p.coords !== null);
      if (valid.length < 2) {
        setErrorMessage('Vui lòng chọn ít nhất 2 địa chỉ hợp lệ để tìm điểm hẹn.');
        return;
      }

      const activeSource = options?.dataSource ?? 'tomtom';
      const tomtomKey = options?.tomtomApiKey?.trim() ?? '';
      const googleKey = options?.googleApiKey?.trim() ?? '';

      if (activeSource === 'tomtom' && !tomtomKey) {
        setErrorMessage(
          'Chưa có TomTom API Key. Vui lòng dán key vào file .env.local (VITE_TOMTOM_API_KEY) hoặc mở nút Cài đặt góc trên phải.',
        );
        return;
      }
      if (activeSource === 'google' && !googleKey) {
        setErrorMessage(
          'Chưa có Google Maps API Key. Vui lòng dán key vào file .env.local hoặc mở nút Cài đặt góc trên phải.',
        );
        return;
      }

      const seq = ++searchSequenceRef.current;
      exactLoadedVenueIdsRef.current.clear();
      setIsLoadingSearch(true);
      setErrorMessage(null);
      setNoticeMessage(null);
      setSelectedVenueId(null);
      setActiveRoutes([]);

      try {
        // Reuse cached midpoint if participants, strategy, and transport mode haven't changed
        // (so switching category or radius never wastes Matrix API quota or jumps the map!)
        const midKey = buildMidpointKey(
          valid,
          activeFilters.midpointStrategy,
          activeFilters.transportMode,
          Boolean(tomtomKey),
        );

        let midResult: MidpointResult;
        if (midpointCacheRef.current?.key === midKey) {
          midResult = midpointCacheRef.current.result;
        } else {
          midResult = await findOptimalMidpoint(
            valid,
            activeFilters.midpointStrategy,
            activeFilters.transportMode,
            tomtomKey,
          );
          if (seq !== searchSequenceRef.current) return;
          midpointCacheRef.current = { key: midKey, result: midResult };
        }

        setMidpoint(midResult);
        if (midResult.note) {
          setNoticeMessage(midResult.note);
        }

        const fetched =
          activeSource === 'google'
            ? await fetchGooglePlacesVenues(
                midResult.coords,
                activeFilters.radiusMeters,
                valid,
                activeFilters.transportMode,
                googleKey,
                activeFilters.category,
              )
            : await fetchTomTomVenues(
                midResult.coords,
                activeFilters.radiusMeters,
                valid,
                activeFilters.transportMode,
                tomtomKey,
                activeFilters.category,
              );

        if (seq !== searchSequenceRef.current) return;

        // Pre-sort by proximity to the midpoint so the most central venues appear and get road-enriched first
        const preSorted = [...fetched].sort(
          (a, b) => a.metrics.distanceToMidpointMeters - b.metrics.distanceToMidpointMeters,
        );

        setRawVenues(preSorted);
        setIsLoadingSearch(false);

        if (options?.preselectVenueId) {
          const match = preSorted.find((v) => v.id === options.preselectVenueId);
          if (match) {
            void loadRoutesForVenue(match, valid, activeFilters.transportMode, tomtomKey);
          }
        }

        // Background road-time enrichment: merge carefully so we NEVER overwrite
        // exact motorcycle routes of a venue the user already clicked!
        void enrichVenuesWithTableDurations(
          valid,
          preSorted,
          midResult.coords,
          activeFilters.transportMode,
          tomtomKey,
        ).then((enriched) => {
          if (seq !== searchSequenceRef.current) return;
          const enrichedMap = new Map(enriched.map((v) => [v.id, v]));
          setRawVenues((prev) =>
            prev.map((item) => {
              if (exactLoadedVenueIdsRef.current.has(item.id)) return item;
              return enrichedMap.get(item.id) ?? item;
            }),
          );
        });
      } catch (err) {
        if (seq !== searchSequenceRef.current) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Đã xảy ra lỗi khi tìm quán quanh điểm hẹn. Vui lòng kiểm tra lại API Key.',
        );
      } finally {
        if (seq === searchSequenceRef.current) {
          setIsLoadingSearch(false);
        }
      }
    },
    [filters, loadRoutesForVenue],
  );

  // Keep participant display names & colors live-synced if user edits a member name
  const participantLookup = useMemo(() => {
    const map = new Map<string, { name: string; color: string }>();
    participants.forEach((p, idx) => {
      map.set(p.id, { name: p.name.trim() || `Người ${idx + 1}`, color: p.color });
    });
    return map;
  }, [participants]);

  const syncedActiveRoutes = useMemo(
    () =>
      activeRoutes.map((leg) => {
        const meta = participantLookup.get(leg.participantId);
        return meta
          ? { ...leg, participantName: meta.name, color: meta.color }
          : leg;
      }),
    [activeRoutes, participantLookup],
  );

  const visibleVenues = useMemo(() => {
    const byCategory =
      filters.category === 'all'
        ? rawVenues
        : rawVenues.filter((v) => v.category === filters.category);

    const synced = byCategory.map((venue) => ({
      ...venue,
      metrics: {
        ...venue.metrics,
        legs: venue.metrics.legs.map((leg) => {
          const meta = participantLookup.get(leg.participantId);
          return meta
            ? { ...leg, participantName: meta.name, color: meta.color }
            : leg;
        }),
      },
    }));

    return synced.sort((a, b) => {
      if (filters.sortBy === 'fairness') {
        if (b.metrics.fairnessScore !== a.metrics.fairnessScore) {
          return b.metrics.fairnessScore - a.metrics.fairnessScore;
        }
        return a.metrics.totalDurationSeconds - b.metrics.totalDurationSeconds;
      }
      if (filters.sortBy === 'total-time') {
        return a.metrics.totalDurationSeconds - b.metrics.totalDurationSeconds;
      }
      return a.metrics.distanceToMidpointMeters - b.metrics.distanceToMidpointMeters;
    });
  }, [rawVenues, filters.category, filters.sortBy, participantLookup]);

  const selectedVenue = useMemo(
    () => visibleVenues.find((v) => v.id === selectedVenueId) ?? null,
    [visibleVenues, selectedVenueId],
  );

  const clearSelection = useCallback(() => {
    routeSequenceRef.current += 1;
    setSelectedVenueId(null);
    setActiveRoutes([]);
    setIsLoadingRoutes(false);
  }, []);

  const resetSearch = useCallback(() => {
    searchSequenceRef.current += 1;
    routeSequenceRef.current += 1;
    midpointCacheRef.current = null;
    exactLoadedVenueIdsRef.current.clear();
    setMidpoint(null);
    setRawVenues([]);
    setSelectedVenueId(null);
    setActiveRoutes([]);
    setErrorMessage(null);
    setNoticeMessage(null);
  }, []);

  return {
    midpoint,
    rawVenues,
    visibleVenues,
    selectedVenue,
    selectedVenueId,
    activeRoutes: syncedActiveRoutes,
    isLoadingSearch,
    isLoadingRoutes,
    errorMessage,
    noticeMessage,
    runSearch,
    loadRoutesForVenue,
    clearSelection,
    resetSearch,
  };
}
