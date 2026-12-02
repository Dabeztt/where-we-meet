import { useEffect, useState } from 'react';
import { AlertCircle, ChevronDown, Coffee, ExternalLink, Info } from 'lucide-react';
import type { Coordinates, Venue, VenueCategory } from '../../../types';
import { buildGoogleMapsNearbyUrl } from '../../../utils/fairness';
import { SketchBadge, SketchButton, SketchCard } from '../../ui';
import { VenueCard } from './VenueCard';
import './VenueList.css';

const PAGE_SIZE = 20;

export interface VenueListProps {
  venues: Venue[];
  midpoint: Coordinates | null;
  category: VenueCategory;
  selectedVenueId: string | null;
  highlightedVenueId: string | null;
  isLoading: boolean;
  errorMessage: string | null;
  noticeMessage: string | null;
  onSelectVenue: (venue: Venue) => void;
  onHoverVenue?: (venueId: string | null) => void;
}

export function VenueList({
  venues,
  midpoint,
  category,
  selectedVenueId,
  highlightedVenueId,
  isLoading,
  errorMessage,
  noticeMessage,
  onSelectVenue,
  onHoverVenue,
}: VenueListProps) {
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  // Reset pagination whenever category or midpoint changes
  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [category, midpoint?.lat, midpoint?.lng]);

  const slicedVenues = venues.slice(0, visibleLimit);
  const remaining = venues.length - slicedVenues.length;

  return (
    <section className="venue-list" aria-label="Danh sách quán gợi ý">
      {errorMessage && (
        <div className="venue-list__alert venue-list__alert--error" role="alert">
          <AlertCircle size={16} strokeWidth={2.2} />
          <span>{errorMessage}</span>
        </div>
      )}

      {noticeMessage && !errorMessage && (
        <div className="venue-list__alert venue-list__alert--notice">
          <Info size={16} strokeWidth={2.2} />
          <span>{noticeMessage}</span>
        </div>
      )}

      {isLoading && (
        <div className="venue-list__skeletons" aria-busy="true">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="venue-list__skeleton">
              <div className="venue-list__skeleton-line venue-list__skeleton-line--title" />
              <div className="venue-list__skeleton-line venue-list__skeleton-line--sub" />
              <div className="venue-list__skeleton-line venue-list__skeleton-line--bar" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && midpoint && (
        <div className="venue-list__summary">
          <div className="venue-list__summary-left">
            <h2 className="venue-list__heading">Quán quanh điểm hẹn</h2>
            <SketchBadge tone="butter" mono>
              {venues.length}
            </SketchBadge>
          </div>

          <a
            href={buildGoogleMapsNearbyUrl(category, midpoint)}
            target="_blank"
            rel="noopener noreferrer"
            className="venue-list__explore-link"
          >
            <span>Mở thêm trên Google Maps</span>
            <ExternalLink size={12.5} strokeWidth={2.2} />
          </a>
        </div>
      )}

      {!isLoading && !midpoint && !errorMessage && (
        <SketchCard variant="flat" padding="md" className="venue-list__empty">
          <span className="venue-list__empty-icon">
            <Coffee size={22} strokeWidth={2} />
          </span>
          <h3 className="venue-list__empty-title">Sẵn sàng tìm quán ở giữa</h3>
          <p className="venue-list__empty-desc">
            Nhập ít nhất 2 địa chỉ hoặc chọn dữ liệu mẫu TP.HCM / Hà Nội ở trên, rồi bấm{' '}
            <strong>Tìm quán ở giữa</strong> để xem danh sách quán phù hợp quanh khu vực giữa nhóm.
          </p>
        </SketchCard>
      )}

      {!isLoading && midpoint && venues.length === 0 && !errorMessage && (
        <SketchCard variant="warm" padding="md" className="venue-list__empty">
          <span className="venue-list__empty-icon">
            <Coffee size={22} strokeWidth={2} />
          </span>
          <h3 className="venue-list__empty-title">Chưa thấy quán nào khớp bộ lọc</h3>
          <p className="venue-list__empty-desc">
            Bạn có thể tăng bán kính lên 2km hoặc 3km, chuyển loại quán về Tất cả, hoặc xem trực
            tiếp khu vực điểm giữa trên Google Maps.
          </p>
          <a
            href={buildGoogleMapsNearbyUrl(category, midpoint)}
            target="_blank"
            rel="noopener noreferrer"
            className="venue-list__empty-cta"
          >
            <span>Tìm quanh điểm hẹn trên Google Maps</span>
            <ExternalLink size={14} strokeWidth={2.2} />
          </a>
        </SketchCard>
      )}

      {!isLoading && slicedVenues.length > 0 && (
        <div className="venue-list__items">
          {slicedVenues.map((venue, index) => (
            <VenueCard
              key={venue.id}
              venue={venue}
              rank={index + 1}
              selected={venue.id === selectedVenueId}
              shuffling={venue.id === highlightedVenueId}
              onSelect={onSelectVenue}
              onHoverChange={onHoverVenue}
            />
          ))}

          {remaining > 0 && (
            <SketchButton
              variant="secondary"
              size="md"
              fullWidth
              onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
              className="venue-list__more-btn"
            >
              <ChevronDown size={15} strokeWidth={2.2} />
              <span>Xem thêm quán (còn {remaining})</span>
            </SketchButton>
          )}
        </div>
      )}
    </section>
  );
}
