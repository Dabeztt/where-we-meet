import { useEffect, useState } from 'react';
import type { AddressSuggestion, Coordinates } from '../types';
import { searchAddress } from '../services/geocoding';

export function useAddressSearch(
  query: string,
  enabled: boolean,
  bias: Coordinates | null,
  tomtomApiKey?: string,
) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    if (!enabled || query.trim().length < 2) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    setIsSearching(true);

    const timer = window.setTimeout(async () => {
      try {
        const results = await searchAddress(query, bias, controller.signal, tomtomApiKey);
        setSuggestions(results);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled, bias, tomtomApiKey]);

  return { suggestions, isSearching, setSuggestions };
}
