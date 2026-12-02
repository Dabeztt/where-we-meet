import { forwardRef } from 'react';
import { Compass, MapPin } from 'lucide-react';
import type { Participant, Venue } from '../../../types';
import { formatDistance, formatDuration } from '../../../utils/fairness';
import './SketchMeetupCard.css';

export interface SketchMeetupCardProps {
  venue: Venue | null;
  participants: Participant[];
}

export const SketchMeetupCard = forwardRef<HTMLDivElement, SketchMeetupCardProps>(
  function SketchMeetupCard({ venue, participants }, ref) {
    const validParticipants = participants.filter((p) => p.coords !== null);
    const avgDuration = venue
      ? Math.round(
          venue.metrics.totalDurationSeconds / Math.max(1, venue.metrics.legs.length),
        )
      : 0;

    return (
      <div ref={ref} className="meetup-note">
        <span className="meetup-note__tape" aria-hidden="true" />

        <div className="meetup-note__brand">
          <span className="meetup-note__brand-icon">
            <Compass size={14} strokeWidth={2.2} />
          </span>
          <span className="meetup-note__brand-name">WHERE WE MEET</span>
          {venue && (
            <span className="meetup-note__score meetup-note__score--mint u-mono">
              Cách tâm {formatDistance(venue.metrics.distanceToMidpointMeters)}
            </span>
          )}
        </div>

        {venue ? (
          <>
            <div className="meetup-note__venue">
              <span className="meetup-note__category">{venue.categoryLabel}</span>
              <h3 className="meetup-note__title">{venue.name}</h3>
              <p className="meetup-note__address">
                <MapPin size={13} strokeWidth={2.2} className="meetup-note__pin" />
                <span>{venue.address}</span>
              </p>
            </div>

            <div className="meetup-note__divider" />

            <ul className="meetup-note__legs">
              {venue.metrics.legs.map((leg) => (
                <li key={leg.participantId} className="meetup-note__leg">
                  <span className="meetup-note__person">
                    <span
                      className="meetup-note__dot"
                      style={{ backgroundColor: leg.color }}
                    />
                    <span className="meetup-note__person-name">{leg.participantName}</span>
                  </span>
                  <span className="meetup-note__time u-mono">
                    {formatDistance(leg.distanceMeters)} · {formatDuration(leg.durationSeconds)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="meetup-note__footer u-mono">
              <span>Trung bình: {formatDuration(avgDuration)}/người</span>
              <span>Chênh lệch: {formatDuration(venue.metrics.spreadSeconds)}</span>
            </div>
          </>
        ) : (
          <div className="meetup-note__venue">
            <h3 className="meetup-note__title">Nhóm {validParticipants.length} thành viên</h3>
            <p className="meetup-note__address">
              Chọn 1 quán trong danh sách để hiện chi tiết thời gian di chuyển lên tờ ghi chú này.
            </p>
          </div>
        )}
      </div>
    );
  },
);
