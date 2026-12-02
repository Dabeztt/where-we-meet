import type { RouteLeg } from '../../../types';
import { formatDuration } from '../../../utils/fairness';
import './FairnessBars.css';

export interface FairnessBarsProps {
  legs: RouteLeg[];
  compact?: boolean;
}

export function FairnessBars({ legs, compact = false }: FairnessBarsProps) {
  if (legs.length === 0) return null;

  const maxDuration = Math.max(...legs.map((l) => l.durationSeconds), 60);

  return (
    <div className={`fairness-bars ${compact ? 'fairness-bars--compact' : ''}`}>
      {legs.map((leg) => {
        const pct = Math.max(16, Math.round((leg.durationSeconds / maxDuration) * 100));
        return (
          <div key={leg.participantId} className="fairness-bars__row">
            <span className="fairness-bars__person">
              <span
                className="fairness-bars__dot"
                style={{ backgroundColor: leg.color }}
                aria-hidden="true"
              />
              <span className="fairness-bars__name">{leg.participantName}</span>
            </span>

            <div className="fairness-bars__track" aria-hidden="true">
              <div
                className="fairness-bars__fill"
                style={{ width: `${pct}%`, backgroundColor: leg.color }}
              />
            </div>

            <span className="fairness-bars__time u-mono">
              {formatDuration(leg.durationSeconds)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
