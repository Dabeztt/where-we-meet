import { useCallback, useMemo, useState } from 'react';
import type { Coordinates, Participant, PresetGroup } from '../types';
import { getParticipantColor } from '../utils/colors';

const MIN_PARTICIPANTS = 2;
const MAX_PARTICIPANTS = 10;

function createEmptyParticipants(count = 4): Participant[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p-${idx + 1}`,
    name: `Người ${idx + 1}`,
    address: '',
    coords: null,
    color: getParticipantColor(idx),
  }));
}

export function useParticipants(initialParticipants?: Participant[]) {
  const [participants, setParticipants] = useState<Participant[]>(() =>
    initialParticipants && initialParticipants.length >= MIN_PARTICIPANTS
      ? initialParticipants
      : createEmptyParticipants(4),
  );
  const [pickingParticipantId, setPickingParticipantId] = useState<string | null>(null);

  const validParticipants = useMemo(
    () => participants.filter((p) => p.coords !== null),
    [participants],
  );

  const canAdd = participants.length < MAX_PARTICIPANTS;
  const canRemove = participants.length > MIN_PARTICIPANTS;

  const addParticipant = useCallback(() => {
    setParticipants((prev) => {
      if (prev.length >= MAX_PARTICIPANTS) return prev;
      const nextIndex = prev.length;
      return [
        ...prev,
        {
          id: `p-${Date.now()}-${nextIndex}`,
          name: `Người ${nextIndex + 1}`,
          address: '',
          coords: null,
          color: getParticipantColor(nextIndex),
        },
      ];
    });
  }, []);

  const removeParticipant = useCallback((id: string) => {
    setParticipants((prev) => {
      if (prev.length <= MIN_PARTICIPANTS) return prev;
      return prev
        .filter((p) => p.id !== id)
        .map((p, idx) => ({
          ...p,
          color: getParticipantColor(idx),
        }));
    });
    setPickingParticipantId((curr) => (curr === id ? null : curr));
  }, []);

  const updateName = useCallback((id: string, name: string) => {
    setParticipants((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)));
  }, []);

  const updateAddressText = useCallback((id: string, address: string) => {
    setParticipants((prev) =>
      prev.map((p) => (p.id === id ? { ...p, address, coords: null } : p)),
    );
  }, []);

  const setParticipantLocation = useCallback(
    (id: string, address: string, coords: Coordinates) => {
      setParticipants((prev) =>
        prev.map((p) => (p.id === id ? { ...p, address, coords } : p)),
      );
      setPickingParticipantId((curr) => (curr === id ? null : curr));
    },
    [],
  );

  const applyPreset = useCallback((preset: PresetGroup): Participant[] => {
    const next: Participant[] = preset.participants.map((item, idx) => ({
      id: `p-preset-${idx + 1}`,
      name: item.name,
      address: item.address,
      coords: { ...item.coords },
      color: getParticipantColor(idx),
    }));
    setParticipants(next);
    setPickingParticipantId(null);
    return next;
  }, []);

  const clearAll = useCallback(() => {
    setParticipants(createEmptyParticipants(4));
    setPickingParticipantId(null);
  }, []);

  return {
    participants,
    validParticipants,
    canAdd,
    canRemove,
    pickingParticipantId,
    setPickingParticipantId,
    addParticipant,
    removeParticipant,
    updateName,
    updateAddressText,
    setParticipantLocation,
    applyPreset,
    clearAll,
  };
}
