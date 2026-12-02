import { Clock, ExternalLink, Loader2, MapPin, Share2, Star, X } from 'lucide-react';
import type { RouteLeg, Venue } from '../../../types';
import {
  buildGoogleMapsPlaceUrl,
  formatDistance,
  formatDuration,
} from '../../../utils/fairness';
import { SketchBadge, SketchButton, SketchCard } from '../../ui';
import './VenueDetail.css';

export interface VenueDetailProps {
  venue: Venue;
  routes: RouteLeg[];
  isLoadingRoutes: boolean;
  onClose: () => void;
  onOpenShare: () => void;
}

export function VenueDetail({
  venue,
  routes,
  isLoadingRoutes,
  onClose,
  onOpenShare,
}: VenueDetailProps) {
  const activeLegs = routes.length > 0 ? routes : venue.metrics.legs;
  const avgDuration = Math.round(
    venue.metrics.totalDurationSeconds / Math.max(1, activeLegs.length),
  );

  return (
    <SketchCard tape="mint" padding="md" className="venue-detail">
      <div className="venue-detail__header">
        <div className="venue-detail__heading">
          <div className="venue-detail__badges">
            <SketchBadge tone="neutral">{venue.categoryLabel}</SketchBadge>
            <SketchBadge tone="mint" mono>
              Cách tâm {formatDistance(venue.metrics.distanceToMidpointMeters)}
            </SketchBadge>
            {typeof venue.rating === 'number' && (
              <SketchBadge tone="butter" mono>
                <Star size={11} strokeWidth={2.3} fill="currentColor" />
                <span>
                  {venue.rating.toFixed(1)}
                  {venue.userRatingsTotal ? ` (${venue.userRatingsTotal})` : ''}
                </span>
              </SketchBadge>
            )}
          </div>
          <h3 className="venue-detail__title">{venue.name}</h3>
        </div>

        <SketchButton
          variant="ghost"
          size="sm"
          iconOnly
          onClick={onClose}
          aria-label="Đóng chi tiết quán"
        >
          <X size={16} strokeWidth={2.2} />
        </SketchButton>
      </div>

      <p className="venue-detail__address">
        <MapPin size={14} strokeWidth={2.2} className="venue-detail__icon" />
        <span>{venue.address}</span>
      </p>

      {(venue.openingHours || typeof venue.openNow === 'boolean') && (
        <p className="venue-detail__hours">
          <Clock size={13.5} strokeWidth={2.2} className="venue-detail__icon" />
          <span>
            {typeof venue.openNow === 'boolean'
              ? venue.openNow
                ? 'Đang mở cửa'
                : 'Hiện đang đóng cửa'
              : venue.openingHours}
          </span>
        </p>
      )}

      <div className="venue-detail__routes-head">
        <span className="venue-detail__routes-title">Quãng đường & thời gian từng người</span>
        {isLoadingRoutes && (
          <span className="venue-detail__loading">
            <Loader2 size={12.5} className="venue-detail__spin" />
            <span>Đang vẽ tuyến đường...</span>
          </span>
        )}
      </div>

      <ul className="venue-detail__legs">
        {activeLegs.map((leg) => (
          <li key={leg.participantId} className="venue-detail__leg">
            <span className="venue-detail__leg-person">
              <span
                className="venue-detail__leg-dot"
                style={{ backgroundColor: leg.color }}
                aria-hidden="true"
              />
              <span className="venue-detail__leg-name">{leg.participantName}</span>
            </span>

            <span className="venue-detail__leg-metrics u-mono">
              <span>{formatDistance(leg.distanceMeters)}</span>
              <span className="venue-detail__leg-sep">/</span>
              <strong>{formatDuration(leg.durationSeconds)}</strong>
              {leg.isEstimated && <span className="venue-detail__est">ước tính</span>}
            </span>
          </li>
        ))}
      </ul>

      <div className="venue-detail__summary u-mono">
        <span>Trung bình: {formatDuration(avgDuration)}/người</span>
        <span>Chênh lệch: {formatDuration(venue.metrics.spreadSeconds)}</span>
      </div>

      <div className="venue-detail__actions">
        <a
          href={buildGoogleMapsPlaceUrl(venue.name, venue.coords, venue.googleMapsUri)}
          target="_blank"
          rel="noopener noreferrer"
          className="venue-detail__gmaps-btn"
        >
          <span>Mở trên Google Maps</span>
          <ExternalLink size={14} strokeWidth={2.2} />
        </a>

        <SketchButton variant="sky" size="sm" onClick={onOpenShare}>
          <Share2 size={14} strokeWidth={2.2} />
          <span>Thẻ chốt kèo</span>
        </SketchButton>
      </div>
    </SketchCard>
  );
}
