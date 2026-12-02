import type { FilterState, Participant, Venue } from '../types';
import { getParticipantColor } from './colors';
import { buildGoogleMapsPlaceUrl, formatDistance, formatDuration } from './fairness';

interface CompactSharePayload {
  p: Array<{ n: string; a: string; lat: number; lng: number }>;
  f?: Partial<FilterState>;
  v?: string; // selected venue id
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeShareState(
  participants: Participant[],
  filters: FilterState,
  selectedVenueId?: string | null,
): string {
  const valid = participants.filter((p) => p.coords !== null);
  const payload: CompactSharePayload = {
    p: valid.map((p) => ({
      n: p.name.trim(),
      a: p.address.trim(),
      lat: Number(p.coords!.lat.toFixed(5)),
      lng: Number(p.coords!.lng.toFixed(5)),
    })),
    f: {
      category: filters.category,
      radiusMeters: filters.radiusMeters,
      transportMode: filters.transportMode,
      midpointStrategy: filters.midpointStrategy,
      sortBy: filters.sortBy,
    },
    ...(selectedVenueId ? { v: selectedVenueId } : {}),
  };

  return toBase64Url(JSON.stringify(payload));
}

export function decodeShareState(encoded: string): {
  participants: Participant[];
  filters?: Partial<FilterState>;
  selectedVenueId?: string;
} | null {
  try {
    const raw = fromBase64Url(encoded);
    const parsed = JSON.parse(raw) as CompactSharePayload;
    if (!parsed || !Array.isArray(parsed.p) || parsed.p.length < 2) {
      return null;
    }

    const participants: Participant[] = parsed.p.slice(0, 10).map((item, idx) => ({
      id: `p-${idx + 1}`,
      name: item.n || `Người ${idx + 1}`,
      address: item.a || `${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}`,
      coords:
        typeof item.lat === 'number' && typeof item.lng === 'number'
          ? { lat: item.lat, lng: item.lng }
          : null,
      color: getParticipantColor(idx),
    }));

    return {
      participants,
      filters: parsed.f,
      selectedVenueId: parsed.v,
    };
  } catch {
    return null;
  }
}

export function buildShareUrl(
  participants: Participant[],
  filters: FilterState,
  selectedVenueId?: string | null,
): string {
  const encoded = encodeShareState(participants, filters, selectedVenueId);
  const url = new URL(window.location.href);
  url.searchParams.set('s', encoded);
  return url.toString();
}

/**
 * Generates clean, zero-emoji plain text summary ready for Zalo / Messenger.
 */
export function buildShareSummaryText(
  venues: Venue[],
  selectedVenue: Venue | null,
  shareUrl: string,
): string {
  const lines: string[] = ['WHERE WE MEET — Gợi ý điểm hẹn công bằng', ''];

  if (selectedVenue) {
    lines.push(`Quán đề xuất: ${selectedVenue.name}`);
    if (selectedVenue.address) {
      lines.push(`Địa chỉ: ${selectedVenue.address}`);
    }
    lines.push(
      `Độ công bằng: ${selectedVenue.metrics.fairnessScore}/100 (chênh lệch tối đa ${formatDuration(selectedVenue.metrics.spreadSeconds)})`,
    );
    lines.push('Thời gian ước tính từng thành viên:');
    for (const leg of selectedVenue.metrics.legs) {
      lines.push(
        `  - ${leg.participantName}: ${formatDuration(leg.durationSeconds)} (${formatDistance(leg.distanceMeters)})`,
      );
    }
    lines.push(
      `Google Maps: ${buildGoogleMapsPlaceUrl(selectedVenue.name, selectedVenue.coords, selectedVenue.googleMapsUri)}`,
    );
  } else if (venues.length > 0) {
    lines.push('Top quán quanh điểm hẹn:');
    venues.slice(0, 5).forEach((venue, index) => {
      lines.push(
        `${index + 1}. ${venue.name} — Công bằng ${venue.metrics.fairnessScore}/100 | ${buildGoogleMapsPlaceUrl(venue.name, venue.coords, venue.googleMapsUri)}`,
      );
    });
  }

  lines.push('');
  lines.push(`Xem bản đồ nhóm: ${shareUrl}`);
  return lines.join('\n');
}
