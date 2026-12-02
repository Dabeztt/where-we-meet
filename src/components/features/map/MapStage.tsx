import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AnimatePresence, motion } from 'motion/react';
import type { Coordinates, Participant, RouteLeg, Venue } from '../../../types';
import { createCircleGeoJson } from '../../../utils/geo';
import { MapControls, type MapTheme } from './MapControls';
import './MapStage.css';

const OPENFREEMAP_LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const CARTO_DARK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

const FALLBACK_VOYAGER_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    voyager: {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
      ],
      tileSize: 256,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    },
  },
  layers: [
    {
      id: 'voyager-layer',
      type: 'raster',
      source: 'voyager',
    },
  ],
};

const DEFAULT_CENTER: [number, number] = [106.7009, 10.7769];

const VENUES_SOURCE_ID = 'wwm-venues-source';
const VENUES_CIRCLE_LAYER_ID = 'wwm-venues-circle';

export interface MapStageProps {
  participants: Participant[];
  midpoint: Coordinates | null;
  radiusMeters: number;
  venues: Venue[];
  selectedVenueId: string | null;
  hoveredVenueId: string | null;
  highlightedVenueId: string | null;
  activeRoutes: RouteLeg[];
  pickingParticipant: Participant | null;
  overlaySlot?: ReactNode;
  onPickMapCoords: (coords: Coordinates) => void;
  onCancelPicking: () => void;
  onSelectVenue: (venue: Venue) => void;
}

export function MapStage({
  participants,
  midpoint,
  radiusMeters,
  venues,
  selectedVenueId,
  hoveredVenueId,
  highlightedVenueId,
  activeRoutes,
  pickingParticipant,
  overlaySlot,
  onPickMapCoords,
  onCancelPicking,
  onSelectVenue,
}: MapStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const memberMarkersRef = useRef<maplibregl.Marker[]>([]);
  const focusMarkerRef = useRef<maplibregl.Marker | null>(null);
  const fallbackUsedRef = useRef(false);

  const [theme, setTheme] = useState<MapTheme>('light');
  const [is3D, setIs3D] = useState(false);
  const [styleReadyVersion, setStyleReadyVersion] = useState(0);
  const styleLoadedRef = useRef(false);

  // Latest refs for native MapLibre click listeners (avoids re-binding listeners)
  const pickingRef = useRef<Participant | null>(pickingParticipant);
  pickingRef.current = pickingParticipant;
  const onPickCoordsRef = useRef(onPickMapCoords);
  onPickCoordsRef.current = onPickMapCoords;
  const venuesRef = useRef<Venue[]>(venues);
  venuesRef.current = venues;
  const onSelectVenueRef = useRef(onSelectVenue);
  onSelectVenueRef.current = onSelectVenue;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: OPENFREEMAP_LIBERTY_STYLE,
      center: DEFAULT_CENTER,
      zoom: 12.2,
      pitch: 0,
      attributionControl: false,
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');

    map.on('style.load', () => {
      styleLoadedRef.current = true;
      setStyleReadyVersion((v) => v + 1);
    });

    map.on('error', () => {
      if (!fallbackUsedRef.current && !styleLoadedRef.current) {
        fallbackUsedRef.current = true;
        map.setStyle(FALLBACK_VOYAGER_STYLE);
      }
    });

    map.on('click', (event) => {
      if (pickingRef.current) {
        onPickCoordsRef.current({
          lat: event.lngLat.lat,
          lng: event.lngLat.lng,
        });
        return;
      }

      // Hit-test GPU-rendered venue circles cleanly
      if (map.getLayer(VENUES_CIRCLE_LAYER_ID)) {
        const hits = map.queryRenderedFeatures(event.point, {
          layers: [VENUES_CIRCLE_LAYER_ID],
        });
        const hitId = hits[0]?.properties?.id as string | undefined;
        if (hitId) {
          const found = venuesRef.current.find((v) => v.id === hitId);
          if (found) {
            onSelectVenueRef.current(found);
          }
        }
      }
    });

    map.on('mousemove', (event) => {
      if (pickingRef.current) {
        map.getCanvas().style.cursor = 'crosshair';
        return;
      }
      if (map.getLayer(VENUES_CIRCLE_LAYER_ID)) {
        const hits = map.queryRenderedFeatures(event.point, {
          layers: [VENUES_CIRCLE_LAYER_ID],
        });
        map.getCanvas().style.cursor = hits.length > 0 ? 'pointer' : '';
      }
    });

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      memberMarkersRef.current.forEach((m) => m.remove());
      memberMarkersRef.current = [];
      focusMarkerRef.current?.remove();
      focusMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const isFirstThemeRef = useRef(true);
  useEffect(() => {
    if (isFirstThemeRef.current) {
      isFirstThemeRef.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    styleLoadedRef.current = false;
    map.setStyle(theme === 'light' ? OPENFREEMAP_LIBERTY_STYLE : CARTO_DARK_STYLE);
  }, [theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      pitch: is3D ? 48 : 0,
      bearing: is3D ? -14 : 0,
      duration: 500,
    });
  }, [is3D]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pickingParticipant ? 'crosshair' : '';
  }, [pickingParticipant]);

  const fitAllPoints = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    const coordsList: [number, number][] = [];
    participants.forEach((p) => {
      if (p.coords) coordsList.push([p.coords.lng, p.coords.lat]);
    });
    if (midpoint) {
      coordsList.push([midpoint.lng, midpoint.lat]);
    }

    const selected = venuesRef.current.find((v) => v.id === selectedVenueId);
    if (selected) {
      coordsList.push([selected.coords.lng, selected.coords.lat]);
    }

    if (coordsList.length === 0) return;

    if (coordsList.length === 1) {
      map.flyTo({ center: coordsList[0], zoom: 14.5, duration: 600 });
      return;
    }

    const bounds = new maplibregl.LngLatBounds(coordsList[0], coordsList[0]);
    for (const pt of coordsList) {
      bounds.extend(pt);
    }

    const hasOverlay = Boolean(selected);
    map.fitBounds(bounds, {
      padding: {
        top: 72,
        bottom: hasOverlay ? 210 : 72,
        left: 64,
        right: 64,
      },
      maxZoom: 15.5,
      duration: 600,
    });
  }, [participants, midpoint, selectedVenueId]);

  useEffect(() => {
    if (!midpoint && !selectedVenueId) return;
    fitAllPoints();
  }, [midpoint, selectedVenueId, fitAllPoints]);

  // 1. GPU GeoJSON layers: Search radius ring + 2-layer static routes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;

    const radiusSourceId = 'wwm-radius-source';
    const radiusData: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: midpoint ? [createCircleGeoJson(midpoint, radiusMeters)] : [],
    };

    const existingRadius = map.getSource(radiusSourceId) as maplibregl.GeoJSONSource | undefined;
    if (existingRadius) {
      existingRadius.setData(radiusData);
    } else {
      map.addSource(radiusSourceId, { type: 'geojson', data: radiusData });
      map.addLayer({
        id: 'wwm-radius-fill',
        type: 'fill',
        source: radiusSourceId,
        paint: {
          'fill-color': '#ffe169',
          'fill-opacity': 0.16,
        },
      });
      map.addLayer({
        id: 'wwm-radius-line',
        type: 'line',
        source: radiusSourceId,
        paint: {
          'line-color': '#2b2927',
          'line-width': 2,
          'line-dasharray': [3, 2],
          'line-opacity': 0.72,
        },
      });
    }

    const routeSourceId = 'wwm-routes-source';
    const routeFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = activeRoutes
      .filter((leg) => leg.geometry.length >= 2)
      .map((leg) => ({
        type: 'Feature',
        properties: {
          color: leg.color,
          estimated: leg.isEstimated ? 1 : 0,
        },
        geometry: {
          type: 'LineString',
          coordinates: leg.geometry,
        },
      }));

    const routeData: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: routeFeatures,
    };

    const existingRoutes = map.getSource(routeSourceId) as maplibregl.GeoJSONSource | undefined;
    if (existingRoutes) {
      existingRoutes.setData(routeData);
    } else {
      map.addSource(routeSourceId, { type: 'geojson', data: routeData });
      map.addLayer({
        id: 'wwm-routes-casing',
        type: 'line',
        source: routeSourceId,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': 8,
          'line-opacity': 0.92,
        },
      });
      map.addLayer({
        id: 'wwm-routes-solid',
        type: 'line',
        source: routeSourceId,
        filter: ['==', ['get', 'estimated'], 0],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4.5,
          'line-opacity': 0.96,
        },
      });
      map.addLayer({
        id: 'wwm-routes-dashed',
        type: 'line',
        source: routeSourceId,
        filter: ['==', ['get', 'estimated'], 1],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3.5,
          'line-dasharray': [2, 2],
          'line-opacity': 0.85,
        },
      });
    }
  }, [midpoint, radiusMeters, activeRoutes, styleReadyVersion]);

  // 2. GPU-accelerated Venue Pins (WebGL circle layer — handles 200+ venues at 60fps with ZERO DOM overhead)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleLoadedRef.current) return;

    const categoryColorMap: Record<string, string> = {
      cafe: '#ffe169', // butter
      drinks: '#bde0fe', // sky
      bar: '#dec9ff', // lavender
      food: '#ffffff', // crisp white
    };

    const venueFeatures: GeoJSON.Feature<GeoJSON.Point>[] = venues.slice(0, 220).map((v, idx) => ({
      type: 'Feature',
      properties: {
        id: v.id,
        rank: idx + 1,
        top: idx < 20 ? 1 : 0,
        fillColor: categoryColorMap[v.category] ?? '#ffffff',
      },
      geometry: {
        type: 'Point',
        coordinates: [v.coords.lng, v.coords.lat],
      },
    }));

    const venueGeoJson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: venueFeatures,
    };

    const existing = map.getSource(VENUES_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (existing) {
      existing.setData(venueGeoJson);
    } else {
      map.addSource(VENUES_SOURCE_ID, { type: 'geojson', data: venueGeoJson });
      map.addLayer({
        id: VENUES_CIRCLE_LAYER_ID,
        type: 'circle',
        source: VENUES_SOURCE_ID,
        paint: {
          'circle-radius': ['case', ['==', ['get', 'top'], 1], 7.5, 5.5],
          'circle-color': ['get', 'fillColor'],
          'circle-stroke-color': '#2b2927',
          'circle-stroke-width': 1.8,
          'circle-opacity': 0.95,
        },
      });
    }
  }, [venues, styleReadyVersion]);

  // 3. Lightweight HTML Markers ONLY for Participants (2-10) & Midpoint (1) — never touched on hover!
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    memberMarkersRef.current.forEach((m) => m.remove());
    memberMarkersRef.current = [];

    if (midpoint) {
      const el = document.createElement('div');
      el.className = 'map-pin map-pin--midpoint';
      el.innerHTML = `
        <span class="map-pin__mid-dot"></span>
        <span class="map-pin__tag map-pin__tag--mid">Điểm giữa</span>
      `;
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([midpoint.lng, midpoint.lat])
        .addTo(map);
      memberMarkersRef.current.push(marker);
    }

    participants.forEach((person, idx) => {
      if (!person.coords) return;

      const el = document.createElement('div');
      el.className = 'map-pin map-pin--member';

      const circle = document.createElement('span');
      circle.className = 'map-pin__circle';
      circle.style.backgroundColor = person.color;
      circle.textContent = String(idx + 1).padStart(2, '0');

      const tag = document.createElement('span');
      tag.className = 'map-pin__tag';
      tag.textContent = person.name || `Người ${idx + 1}`;

      el.appendChild(circle);
      el.appendChild(tag);

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([person.coords.lng, person.coords.lat])
        .addTo(map);
      memberMarkersRef.current.push(marker);
    });
  }, [participants, midpoint]);

  // 4. Single Active/Hovered/Shuffling Focus Pin (replaces tearing down 120 markers on every hover!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    focusMarkerRef.current?.remove();
    focusMarkerRef.current = null;

    const focusId = highlightedVenueId ?? hoveredVenueId ?? selectedVenueId;
    if (!focusId) return;

    const idx = venues.findIndex((v) => v.id === focusId);
    if (idx === -1) return;
    const venue = venues[idx];

    const isSelected = venue.id === selectedVenueId;
    const isShuffling = venue.id === highlightedVenueId;

    const el = document.createElement('button');
    el.type = 'button';
    el.className = [
      'map-pin',
      'map-pin--venue',
      isShuffling ? 'map-pin--shuffling' : isSelected ? 'map-pin--selected' : 'map-pin--hovered',
    ].join(' ');
    el.title = venue.name;

    const num = document.createElement('span');
    num.className = 'map-pin__venue-num';
    num.textContent = String(idx + 1);
    el.appendChild(num);

    const label = document.createElement('span');
    label.className = 'map-pin__venue-label';
    label.textContent = venue.name;
    el.appendChild(label);

    el.addEventListener('click', (event) => {
      event.stopPropagation();
      onSelectVenueRef.current(venue);
    });

    focusMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([venue.coords.lng, venue.coords.lat])
      .addTo(map);
  }, [venues, selectedVenueId, hoveredVenueId, highlightedVenueId]);

  const hasAnyPoint =
    Boolean(midpoint) || participants.some((p) => p.coords !== null);

  return (
    <div className="map-stage">
      <span className="map-stage__tape" aria-hidden="true" />
      <div className="map-stage__frame">
        <div ref={containerRef} className="map-stage__canvas" />

        <MapControls
          theme={theme}
          is3D={is3D}
          canFitBounds={hasAnyPoint}
          pickingName={pickingParticipant?.name ?? null}
          onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
          onToggle3D={() => setIs3D((prev) => !prev)}
          onFitBounds={fitAllPoints}
          onCancelPicking={onCancelPicking}
        />

        {!overlaySlot && participants.some((p) => p.coords !== null) && (
          <div className="map-stage__legend" aria-label="Chú thích thành viên">
            {participants
              .filter((p) => p.coords !== null)
              .map((person, idx) => (
                <span key={person.id} className="map-stage__legend-item">
                  <span
                    className="map-stage__legend-dot"
                    style={{ backgroundColor: person.color }}
                  />
                  <span>
                    {String(idx + 1).padStart(2, '0')} · {person.name}
                  </span>
                </span>
              ))}
          </div>
        )}

        <AnimatePresence>
          {overlaySlot && (
            <motion.div
              className="map-stage__overlay"
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            >
              {overlaySlot}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
