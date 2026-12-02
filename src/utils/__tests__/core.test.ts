import { describe, expect, it } from 'vitest';
import {
  arithmeticCentroid,
  createCircleGeoJson,
  generateCandidateGrid,
  geometricMedian,
  haversineMeters,
  minimaxCenter,
} from '../geo';
import { computeFairnessScore, formatDistance, formatDuration } from '../fairness';
import { buildShareSummaryText, decodeShareState, encodeShareState } from '../shareUrl';
import type { FilterState, Participant } from '../../types';

describe('geo utilities', () => {
  it('computes realistic Haversine distance between two HCMC landmarks', () => {
    const benThanh = { lat: 10.7725, lng: 106.698 };
    const landmark81 = { lat: 10.795, lng: 106.7218 };
    const meters = haversineMeters(benThanh, landmark81);
    expect(meters).toBeGreaterThan(3300);
    expect(meters).toBeLessThan(3900);
  });

  it('finds exact center of a symmetric square with geometricMedian', () => {
    const square = [
      { lat: 10.7, lng: 106.6 },
      { lat: 10.7, lng: 106.8 },
      { lat: 10.9, lng: 106.6 },
      { lat: 10.9, lng: 106.8 },
    ];
    const median = geometricMedian(square);
    const centroid = arithmeticCentroid(square);
    expect(median.lat).toBeCloseTo(10.8, 3);
    expect(median.lng).toBeCloseTo(106.7, 3);
    expect(centroid.lat).toBeCloseTo(10.8, 3);
  });

  it('places minimaxCenter fairly halfway between a cluster of 3 and 1 far participant', () => {
    const skewedGroup = [
      { lat: 10.77, lng: 106.70 },
      { lat: 10.771, lng: 106.701 },
      { lat: 10.769, lng: 106.699 },
      { lat: 10.86, lng: 106.70 }, // ~10km north
    ];
    const center = minimaxCenter(skewedGroup);
    const dCluster = haversineMeters(center, skewedGroup[0]);
    const dFar = haversineMeters(center, skewedGroup[3]);
    // Both the cluster and the far participant should travel ~equal distance (~5km)
    expect(Math.abs(dCluster - dFar)).toBeLessThan(200);
  });

  it('generates candidate grid and valid GeoJSON search circle', () => {
    const pts = [
      { lat: 10.73, lng: 106.72 },
      { lat: 10.8, lng: 106.72 },
      { lat: 10.82, lng: 106.66 },
      { lat: 10.77, lng: 106.67 },
    ];
    const candidates = generateCandidateGrid(pts);
    expect(candidates.length).toBeGreaterThanOrEqual(9);

    const circle = createCircleGeoJson(candidates[0], 1000, 32);
    expect(circle.geometry.type).toBe('Polygon');
    expect(circle.geometry.coordinates[0]).toHaveLength(33);
  });
});

describe('fairness utilities', () => {
  it('scores identical commute durations as 100', () => {
    expect(computeFairnessScore([600, 600, 600, 600])).toBe(100);
  });

  it('penalizes highly imbalanced travel times', () => {
    const balanced = computeFairnessScore([600, 660, 720, 690]);
    const skewed = computeFairnessScore([180, 240, 1800, 1900]);
    expect(balanced).toBeGreaterThan(80);
    expect(skewed).toBeLessThan(55);
  });

  it('penalizes distance skew even when travel durations look similar', () => {
    const evenDist = computeFairnessScore([900, 960, 930, 900], [5000, 5200, 5100, 4900]);
    const skewedDist = computeFairnessScore([900, 960, 930, 900], [9500, 5000, 4800, 2000]);
    expect(evenDist).toBeGreaterThan(skewedDist + 10);
  });

  it('formats Vietnamese distance and duration cleanly', () => {
    expect(formatDistance(450)).toBe('450 m');
    expect(formatDistance(2450)).toBe('2.5 km');
    expect(formatDuration(720)).toBe('12 phút');
    expect(formatDuration(4500)).toBe('1g 15p');
  });
});

describe('shareUrl utilities', () => {
  it('round-trips Vietnamese participant names and filters accurately', () => {
    const participants: Participant[] = [
      {
        id: 'p-1',
        name: 'Minh Thư',
        address: 'Quận 7, TP. Hồ Chí Minh',
        coords: { lat: 10.7292, lng: 106.7189 },
        color: '#E85D75',
      },
      {
        id: 'p-2',
        name: 'Hoàng Huy',
        address: 'Bình Thạnh, TP. Hồ Chí Minh',
        coords: { lat: 10.795, lng: 106.7218 },
        color: '#2E7CF6',
      },
    ];

    const filters: FilterState = {
      category: 'cafe',
      radiusMeters: 2000,
      transportMode: 'motorcycle',
      midpointStrategy: 'fair-route',
      sortBy: 'fairness',
    };

    const encoded = encodeShareState(participants, filters, 'osm-node-123');
    const decoded = decodeShareState(encoded);

    expect(decoded).not.toBeNull();
    expect(decoded?.participants).toHaveLength(2);
    expect(decoded?.participants[0].name).toBe('Minh Thư');
    expect(decoded?.participants[0].address).toBe('Quận 7, TP. Hồ Chí Minh');
    expect(decoded?.filters?.category).toBe('cafe');
    expect(decoded?.filters?.radiusMeters).toBe(2000);
    expect(decoded?.selectedVenueId).toBe('osm-node-123');
  });

  it('produces clean summary text without emoji characters', () => {
    const text = buildShareSummaryText([], null, 'https://example.com/?s=abc');
    expect(text).toContain('WHERE WE MEET');
    expect(text).toContain('https://example.com/?s=abc');
    expect(/\p{Extended_Pictographic}/u.test(text)).toBe(false);
  });
});
