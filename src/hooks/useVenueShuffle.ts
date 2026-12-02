import { useCallback, useEffect, useRef, useState } from 'react';
import type { Venue } from '../types';

/**
 * Runs a crisp slot-highlight shuffle across the top candidate venues
 * and selects one winner without visual clutter.
 */
export function useVenueShuffle(onPick: (venue: Venue) => void) {
  const [isShuffling, setIsShuffling] = useState(false);
  const [highlightedVenueId, setHighlightedVenueId] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const triggerShuffle = useCallback(
    (venues: Venue[]) => {
      const pool = venues.slice(0, Math.min(6, venues.length));
      if (pool.length === 0) return;

      if (pool.length === 1) {
        onPick(pool[0]);
        return;
      }

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }

      setIsShuffling(true);
      const winnerIndex = Math.floor(Math.random() * pool.length);
      const totalSteps = pool.length * 2 + winnerIndex;
      let step = 0;

      const tick = () => {
        const current = pool[step % pool.length];
        setHighlightedVenueId(current.id);

        if (step >= totalSteps) {
          setIsShuffling(false);
          setHighlightedVenueId(null);
          onPick(pool[winnerIndex]);
          return;
        }

        step += 1;
        // Gradually slow down like a tactile roulette wheel
        const delay = 65 + Math.round((step / totalSteps) * 145);
        timerRef.current = window.setTimeout(tick, delay);
      };

      tick();
    },
    [onPick],
  );

  return {
    isShuffling,
    highlightedVenueId,
    triggerShuffle,
  };
}
