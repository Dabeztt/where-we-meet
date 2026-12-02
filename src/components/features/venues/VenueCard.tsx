import { ExternalLink, MapPin, Star } from 'lucide-react';
import type { Venue } from '../../../types';
import {
  buildGoogleMapsPlaceUrl,
  formatDistance,
  formatDuration,
  getFairnessLabel,
} from '../../../utils/fairness';
import { SketchBadge } from '../../ui';
import { FairnessBars } from './FairnessBars';
import './VenueCard.css';

export interface VenueCardProps {
  venue: Venue;
  rank: number;
  selected: boolean;
  shuffling: boolean;
  onSelect: (venue: Venue) => void;
  onHoverChange?: (venueId: string | null) => void;
}

export function VenueCard({
  venue,
  rank,
  selected,
  shuffling,
  onSelect,
  onHoverChange,
}: VenueCardProps) {
  const fairness = getFairnessLabel(venue.metrics.fairnessScore);

  const classes = [
    'venue-card',
    selected ? 'venue-card--selected' : '',
    shuffling ? 'venue-card--shuffling' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article
      className={classes}
      onClick={() => onSelect(venue)}
      onMouseEnter={() => onHoverChange?.(venue.id)}
      onMouseLeave={() => onHoverChange?.(null)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(venue);
        }
      }}
    >
      <div className="venue-card__header">
        <div className="venue-card__title-wrap">
          <span className="venue-card__rank u-mono">#{rank}</span>
          <h3 className="venue-card__title">{venue.name}</h3>
        </div>

        <SketchBadge tone={fairness.tone} mono>
          {venue.metrics.fairnessScore}/100
        </SketchBadge>
      </div>

      <div className="venue-card__meta">
        <SketchBadge tone="neutral">{venue.categoryLabel}</SketchBadge>

        {typeof venue.rating === 'number' && (
          <SketchBadge tone="butter" mono>
            <Star size={11} strokeWidth={2.4} fill="currentColor" />
            <span>{venue.rating.toFixed(1)}</span>
          </SketchBadge>
        )}

        <span className="venue-card__spread u-mono">
          Chênh {formatDuration(venue.metrics.spreadSeconds)}
        </span>
      </div>

      <p className="venue-card__address">
        <MapPin size={12.5} strokeWidth={2.2} className="venue-card__address-icon" />
        <span>
          {venue.address} — cách tâm {formatDistance(venue.metrics.distanceToMidpointMeters)}
        </span>
      </p>

      <div className="venue-card__bars">
        <FairnessBars legs={venue.metrics.legs} compact />
      </div>

      <div className="venue-card__footer">
        <span className="venue-card__hint">
          {selected ? 'Đang xem đường đi trên bản đồ' : 'Bấm để vẽ đường đi của cả nhóm'}
        </span>

        <a
          href={buildGoogleMapsPlaceUrl(venue.name, venue.coords, venue.googleMapsUri)}
          target="_blank"
          rel="noopener noreferrer"
          className="venue-card__gmaps"
          onClick={(e) => e.stopPropagation()}
        >
          <span>Google Maps</span>
          <ExternalLink size={12} strokeWidth={2.2} />
        </a>
      </div>
    </article>
  );
}
