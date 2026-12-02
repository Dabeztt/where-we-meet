import { useCallback, useMemo, useRef, useState } from 'react';
import type {
  DataSource,
  FilterState,
  MidpointResult,
  Participant,
  RouteLeg,
  Venue,
} from '../types';
import {
  enrichVenuesWithTableDurations,
  fetchStaticRoutesToVenue,
  findOptimalMidpoint,
} from '../services/routing';
import { fetchOverpassVenues } from '../services/venuesOverpass';
import { fetchGooglePlacesVenues } from '../services/venuesGoogle';
import { buildVenueMetrics } from '../utils/fairness';

export interface SearchOptions {
  dataSource: DataSource;
  googleApiKey: string;
  preselectVenueId?: string | null;
}

export function useMeetingSearch(filters: FilterState) {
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

  const loadRoutesForVenue = useCallback(
    async (venue: Venue, participants: Participant[], mode = filters.transportMode) => {
      const seq = ++routeSequenceRef.current;
      setSelectedVenueId(venue.id);
      setIsLoadingRoutes(true);

      // Show existing straight/table legs immediately for responsiveness
      setActiveRoutes(venue.metrics.legs);

      try {
        const legs = await fetchStaticRoutesToVenue(participants, venue.coords, mode);
        if (seq !== routeSequenceRef.current) return;
        setActiveRoutes(legs);

        // Update metrics of the selected venue with exact route distances & durations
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
      participants: Participant[],
      overrideFilters?: FilterState,
      options?: SearchOptions,
    ) => {
      const activeFilters = overrideFilters ?? filters;
      const valid = participants.filter((p) => p.coords !== null);
      if (valid.length < 2) {
        setErrorMessage('Vui lòng chọn ít nhất 2 địa chỉ hợp lệ để tìm điểm hẹn.');
        return;
      }

      const seq = ++searchSequenceRef.current;
      setIsLoadingSearch(true);
      setErrorMessage(null);
      setNoticeMessage(null);
      setSelectedVenueId(null);
      setActiveRoutes([]);

      try {
        const midResult = await findOptimalMidpoint(
          valid,
          activeFilters.midpointStrategy,
          activeFilters.transportMode,
        );
        if (seq !== searchSequenceRef.current) return;

        setMidpoint(midResult);
        if (midResult.note) {
          setNoticeMessage(midResult.note);
        }

        let fetched: Venue[] = [];
        const useGoogle =
          options?.dataSource === 'google' && Boolean(options?.googleApiKey.trim());

        if (useGoogle) {
          try {
            fetched = await fetchGooglePlacesVenues(
              midResult.coords,
              activeFilters.radiusMeters,
              valid,
              activeFilters.transportMode,
              options!.googleApiKey.trim(),
              activeFilters.category,
            );
          } catch (googleErr) {
            setNoticeMessage(
              `${(googleErr as Error).message} Đã tự động chuyển về nguồn miễn phí OpenStreetMap.`,
            );
            fetched = await fetchOverpassVenues(
              midResult.coords,
              activeFilters.radiusMeters,
              valid,
              activeFilters.transportMode,
            );
          }
        } else {
          fetched = await fetchOverpassVenues(
            midResult.coords,
            activeFilters.radiusMeters,
            valid,
            activeFilters.transportMode,
          );
        }

        if (seq !== searchSequenceRef.current) return;

        // Sort initially by proximity to midpoint before enriching the top 24 with real road travel times
        const preSorted = [...fetched].sort(
          (a, b) => a.metrics.distanceToMidpointMeters - b.metrics.distanceToMidpointMeters,
        );

        const enriched = await enrichVenuesWithTableDurations(
          valid,
          preSorted,
          midResult.coords,
          activeFilters.transportMode,
        );
        if (seq !== searchSequenceRef.current) return;

        setRawVenues(enriched);

        if (options?.preselectVenueId) {
          const match = enriched.find((v) => v.id === options.preselectVenueId);
          if (match) {
            void loadRoutesForVenue(match, valid, activeFilters.transportMode);
          }
        }
      } catch (err) {
        if (seq !== searchSequenceRef.current) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Đã xảy ra lỗi khi tìm quán quanh điểm hẹn. Vui lòng thử lại.',
        );
      } finally {
        if (seq === searchSequenceRef.current) {
          setIsLoadingSearch(false);
        }
      }
    },
    [filters, loadRoutesForVenue],
  );

  const visibleVenues = useMemo(() => {
    const byCategory =
      filters.category === 'all'
        ? rawVenues
        : rawVenues.filter((v) => v.category === filters.category);

    const sorted = [...byCategory].sort((a, b) => {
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

    return sorted;
  }, [rawVenues, filters.category, filters.sortBy]);

  const selectedVenue = useMemo(
    () => rawVenues.find((v) => v.id === selectedVenueId) ?? null,
    [rawVenues, selectedVenueId],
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
    activeRoutes,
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
