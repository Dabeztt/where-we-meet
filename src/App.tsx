import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Coordinates,
  DataSource,
  FilterState,
  MidpointStrategy,
  Participant,
  PresetGroup,
  TransportMode,
  Venue,
  VenueCategory,
  VenueSortBy,
} from './types';
import { useParticipants } from './hooks/useParticipants';
import { useMeetingSearch } from './hooks/useMeetingSearch';
import { useVenueShuffle } from './hooks/useVenueShuffle';
import { reverseGeocode, searchAddress } from './services/geocoding';
import { arithmeticCentroid } from './utils/geo';
import { decodeShareState } from './utils/shareUrl';
import { TopBar } from './components/layout/TopBar/TopBar';
import { AppShell, type MobilePane } from './components/layout/AppShell/AppShell';
import { ParticipantPanel } from './components/features/participants/ParticipantPanel';
import { FilterBar } from './components/features/filters/FilterBar';
import { VenueDetail } from './components/features/venues/VenueDetail';
import { VenueList } from './components/features/venues/VenueList';
import { MapStage } from './components/features/map/MapStage';
import { ShareModal } from './components/features/share/ShareModal';
import { SettingsModal } from './components/features/settings/SettingsModal';

const STORAGE_KEY_API = 'wwm_google_api_key';
const STORAGE_KEY_SOURCE = 'wwm_data_source';
const ENV_GOOGLE_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

const DEFAULT_FILTERS: FilterState = {
  category: 'all',
  radiusMeters: 1000,
  transportMode: 'driving',
  midpointStrategy: 'fair-route',
  sortBy: 'fairness',
};

function readInitialUrlState() {
  const params = new URLSearchParams(window.location.search);
  const encoded = params.get('s');
  if (!encoded) return null;
  return decodeShareState(encoded);
}

export function App() {
  const initialShared = useMemo(() => readInitialUrlState(), []);

  const [filters, setFilters] = useState<FilterState>(() => ({
    ...DEFAULT_FILTERS,
    ...(initialShared?.filters ?? {}),
  }));

  const [googleApiKey, setGoogleApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_API) || ENV_GOOGLE_KEY;
    } catch {
      return ENV_GOOGLE_KEY;
    }
  });

  const [dataSource, setDataSource] = useState<DataSource>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SOURCE);
      if (saved === 'google' || saved === 'osm') return saved;
      return ENV_GOOGLE_KEY ? 'google' : 'osm';
    } catch {
      return ENV_GOOGLE_KEY ? 'google' : 'osm';
    }
  });

  const [mobilePane, setMobilePane] = useState<MobilePane>('panel');
  const [shareOpen, setShareOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isParticipantsCollapsed, setIsParticipantsCollapsed] = useState(false);
  const [hoveredVenueId, setHoveredVenueId] = useState<string | null>(null);
  const [isResolvingTyped, setIsResolvingTyped] = useState(false);

  const {
    participants,
    validParticipants,
    canAdd,
    canRemove,
    pickingParticipantId,
    setPickingParticipantId,
    addParticipant,
    removeParticipant,
    updateName,
    updateAddressText,
    setParticipantLocation,
    applyPreset,
    clearAll,
  } = useParticipants(initialShared?.participants);

  const {
    midpoint,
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
  } = useMeetingSearch(filters);

  // Ready participants = either already geocoded OR user typed >= 2 chars (will auto-geocode on submit)
  const readyCount = useMemo(
    () =>
      participants.filter((p) => p.coords !== null || p.address.trim().length >= 2).length,
    [participants],
  );

  const handleSelectVenue = useCallback(
    (venue: Venue) => {
      void loadRoutesForVenue(venue, validParticipants, filters.transportMode);
      if (window.innerWidth <= 960) {
        setMobilePane('map');
      }
    },
    [loadRoutesForVenue, validParticipants, filters.transportMode],
  );

  const { isShuffling, highlightedVenueId, triggerShuffle } = useVenueShuffle(handleSelectVenue);

  // Auto-run search if opened from a shared URL (?s=...)
  const didBootSharedRef = useRef(false);
  useEffect(() => {
    if (didBootSharedRef.current) return;
    if (initialShared && initialShared.participants.length >= 2) {
      didBootSharedRef.current = true;
      setIsParticipantsCollapsed(true);
      void runSearch(initialShared.participants, filters, {
        dataSource,
        googleApiKey,
        preselectVenueId: initialShared.selectedVenueId ?? null,
      });
    }
  }, [initialShared, filters, dataSource, googleApiKey, runSearch]);

  const searchBias = useMemo(() => {
    const coords = validParticipants.map((p) => p.coords!).filter(Boolean);
    return coords.length > 0 ? arithmeticCentroid(coords) : null;
  }, [validParticipants]);

  const pickingParticipant = useMemo(
    () => participants.find((p) => p.id === pickingParticipantId) ?? null,
    [participants, pickingParticipantId],
  );

  const handleTogglePickOnMap = useCallback(
    (id: string) => {
      setPickingParticipantId((curr) => {
        const next = curr === id ? null : id;
        if (next) setMobilePane('map');
        return next;
      });
    },
    [setPickingParticipantId],
  );

  const handlePickMapCoords = useCallback(
    async (coords: Coordinates) => {
      if (!pickingParticipantId) return;
      const targetId = pickingParticipantId;
      setParticipantLocation(targetId, `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`, coords);
      const readable = await reverseGeocode(coords);
      setParticipantLocation(targetId, readable, coords);
    },
    [pickingParticipantId, setParticipantLocation],
  );

  /**
   * Auto-geocodes any participant row where the user typed an address
   * without clicking the autocomplete dropdown, then executes the midpoint search.
   */
  const resolveAndSearch = useCallback(
    async (nextFilters: FilterState, sourceList: Participant[] = participants) => {
      const needsGeocode = sourceList.filter(
        (p) => p.coords === null && p.address.trim().length >= 2,
      );

      let resolvedList = sourceList;

      if (needsGeocode.length > 0) {
        setIsResolvingTyped(true);
        try {
          const updates = await Promise.all(
            needsGeocode.map(async (person) => {
              const matches = await searchAddress(person.address, searchBias);
              return { id: person.id, match: matches[0] ?? null };
            }),
          );

          const updateMap = new Map(updates.map((u) => [u.id, u.match]));
          resolvedList = sourceList.map((person) => {
            const found = updateMap.get(person.id);
            if (!found) return person;
            const fullLabel = found.secondary
              ? `${found.label}, ${found.secondary}`
              : found.label;
            setParticipantLocation(person.id, fullLabel, found.coords);
            return { ...person, address: fullLabel, coords: found.coords };
          });
        } finally {
          setIsResolvingTyped(false);
        }
      }

      const validNow = resolvedList.filter((p) => p.coords !== null);
      if (validNow.length >= 2) {
        setIsParticipantsCollapsed(true);
      }

      await runSearch(resolvedList, nextFilters, { dataSource, googleApiKey });
    },
    [participants, searchBias, setParticipantLocation, runSearch, dataSource, googleApiKey],
  );

  const handleApplyPreset = useCallback(
    (preset: PresetGroup) => {
      const nextMembers = applyPreset(preset);
      setIsParticipantsCollapsed(true);
      void runSearch(nextMembers, filters, { dataSource, googleApiKey });
    },
    [applyPreset, runSearch, filters, dataSource, googleApiKey],
  );

  const handleClearAll = useCallback(() => {
    clearAll();
    resetSearch();
    setIsParticipantsCollapsed(false);
    setHoveredVenueId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('s');
    window.history.replaceState({}, '', url.toString());
  }, [clearAll, resetSearch]);

  const handleChangeCategory = (category: VenueCategory) => {
    const next = { ...filters, category };
    setFilters(next);
    if (dataSource === 'google' && googleApiKey.trim() && midpoint && validParticipants.length >= 2) {
      void runSearch(participants, next, { dataSource, googleApiKey });
    }
  };

  const handleChangeSort = (sortBy: VenueSortBy) => {
    setFilters((prev) => ({ ...prev, sortBy }));
  };

  const handleChangeRadius = (radiusMeters: number) => {
    const next = { ...filters, radiusMeters };
    setFilters(next);
    if (midpoint && validParticipants.length >= 2) {
      void runSearch(participants, next, { dataSource, googleApiKey });
    }
  };

  const handleChangeTransport = (transportMode: TransportMode) => {
    const next = { ...filters, transportMode };
    setFilters(next);
    if (midpoint && validParticipants.length >= 2) {
      void runSearch(participants, next, { dataSource, googleApiKey });
    }
  };

  const handleChangeStrategy = (midpointStrategy: MidpointStrategy) => {
    const next = { ...filters, midpointStrategy };
    setFilters(next);
    if (midpoint && validParticipants.length >= 2) {
      void runSearch(participants, next, { dataSource, googleApiKey });
    }
  };

  const handleSaveSettings = (nextSource: DataSource, nextKey: string) => {
    setDataSource(nextSource);
    setGoogleApiKey(nextKey);
    try {
      localStorage.setItem(STORAGE_KEY_SOURCE, nextSource);
      localStorage.setItem(STORAGE_KEY_API, nextKey);
    } catch {
      // Ignore storage errors
    }
    if (midpoint && validParticipants.length >= 2) {
      void runSearch(participants, filters, {
        dataSource: nextSource,
        googleApiKey: nextKey,
      });
    }
  };

  const activeSourceLabel =
    dataSource === 'google' && googleApiKey ? 'Google Places' : 'OpenStreetMap';

  return (
    <>
      <AppShell
        mobilePane={mobilePane}
        onChangeMobilePane={setMobilePane}
        venueCount={visibleVenues.length}
        topBar={
          <TopBar
            canShare={validParticipants.length >= 2}
            dataSourceLabel={activeSourceLabel}
            onOpenShare={() => setShareOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        }
        sidebar={
          <>
            <ParticipantPanel
              participants={participants}
              validCount={validParticipants.length}
              readyCount={readyCount}
              canAdd={canAdd}
              canRemove={canRemove}
              collapsed={isParticipantsCollapsed}
              canCollapse={Boolean(midpoint)}
              pickingParticipantId={pickingParticipantId}
              isSearching={isLoadingSearch || isResolvingTyped}
              searchBias={searchBias}
              onToggleCollapse={() => setIsParticipantsCollapsed((prev) => !prev)}
              onAdd={addParticipant}
              onRemove={removeParticipant}
              onUpdateName={updateName}
              onUpdateAddressText={updateAddressText}
              onSelectLocation={setParticipantLocation}
              onTogglePickOnMap={handleTogglePickOnMap}
              onApplyPreset={handleApplyPreset}
              onClearAll={handleClearAll}
              onFindMidpoint={() => void resolveAndSearch(filters)}
            />

            <FilterBar
              filters={filters}
              hasVenues={visibleVenues.length > 0}
              isShuffling={isShuffling}
              onChangeCategory={handleChangeCategory}
              onChangeRadius={handleChangeRadius}
              onChangeTransport={handleChangeTransport}
              onChangeStrategy={handleChangeStrategy}
              onChangeSort={handleChangeSort}
              onShuffle={() => triggerShuffle(visibleVenues)}
            />

            <VenueList
              venues={visibleVenues}
              midpoint={midpoint?.coords ?? null}
              category={filters.category}
              selectedVenueId={selectedVenueId}
              highlightedVenueId={highlightedVenueId}
              isLoading={isLoadingSearch || isResolvingTyped}
              errorMessage={errorMessage}
              noticeMessage={noticeMessage}
              onSelectVenue={handleSelectVenue}
              onHoverVenue={setHoveredVenueId}
            />
          </>
        }
        stage={
          <MapStage
            participants={participants}
            midpoint={midpoint?.coords ?? null}
            radiusMeters={filters.radiusMeters}
            venues={visibleVenues}
            selectedVenueId={selectedVenueId}
            hoveredVenueId={hoveredVenueId}
            highlightedVenueId={highlightedVenueId}
            activeRoutes={activeRoutes}
            pickingParticipant={pickingParticipant}
            overlaySlot={
              selectedVenue ? (
                <VenueDetail
                  venue={selectedVenue}
                  routes={activeRoutes}
                  isLoadingRoutes={isLoadingRoutes}
                  onClose={clearSelection}
                  onOpenShare={() => setShareOpen(true)}
                />
              ) : null
            }
            onPickMapCoords={handlePickMapCoords}
            onCancelPicking={() => setPickingParticipantId(null)}
            onSelectVenue={handleSelectVenue}
          />
        }
      />

      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        participants={participants}
        filters={filters}
        venues={visibleVenues}
        selectedVenue={selectedVenue}
      />

      <SettingsModal
        key={`${dataSource}-${googleApiKey}-${settingsOpen ? 'open' : 'closed'}`}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        dataSource={dataSource}
        googleApiKey={googleApiKey}
        onSave={handleSaveSettings}
      />
    </>
  );
}

export default App;
