import { useState, type KeyboardEvent } from 'react';
import { Check, Crosshair, Loader2, LocateFixed, Trash2 } from 'lucide-react';
import type { AddressSuggestion, Coordinates, Participant } from '../../../types';
import { useAddressSearch } from '../../../hooks/useAddressSearch';
import { reverseGeocode } from '../../../services/geocoding';
import { SketchButton, SketchInput } from '../../ui';
import { AddressAutocomplete } from './AddressAutocomplete';
import './ParticipantRow.css';

export interface ParticipantRowProps {
  participant: Participant;
  index: number;
  canRemove: boolean;
  isPickingOnMap: boolean;
  searchBias: Coordinates | null;
  tomtomApiKey?: string;
  onUpdateName: (id: string, name: string) => void;
  onUpdateAddressText: (id: string, address: string) => void;
  onSelectLocation: (id: string, address: string, coords: Coordinates) => void;
  onTogglePickOnMap: (id: string) => void;
  onRemove: (id: string) => void;
}

export function ParticipantRow({
  participant,
  index,
  canRemove,
  isPickingOnMap,
  searchBias,
  tomtomApiKey,
  onUpdateName,
  onUpdateAddressText,
  onSelectLocation,
  onTogglePickOnMap,
  onRemove,
}: ParticipantRowProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isLocating, setIsLocating] = useState(false);

  const shouldSearch = isFocused && participant.coords === null;
  const { suggestions, isSearching, setSuggestions } = useAddressSearch(
    participant.address,
    shouldSearch,
    searchBias,
    tomtomApiKey,
  );

  const showDropdown = shouldSearch && participant.address.trim().length >= 2;

  const handleSelectSuggestion = (item: AddressSuggestion) => {
    const fullAddress = item.secondary ? `${item.label}, ${item.secondary}` : item.label;
    onSelectLocation(participant.id, fullAddress, item.coords);
    setSuggestions([]);
    setIsFocused(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown || suggestions.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = suggestions[activeIndex] ?? suggestions[0];
      if (target) handleSelectSuggestion(target);
    } else if (event.key === 'Escape') {
      setIsFocused(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation || isLocating) return;
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords: Coordinates = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        const label = await reverseGeocode(coords, tomtomApiKey);
        onSelectLocation(participant.id, label, coords);
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 7000 },
    );
  };

  const orderLabel = String(index + 1).padStart(2, '0');

  return (
    <div className={`participant-row ${isPickingOnMap ? 'participant-row--picking' : ''}`}>
      <div className="participant-row__top">
        <span
          className="participant-row__marker"
          style={{ backgroundColor: participant.color }}
          aria-hidden="true"
        >
          {orderLabel}
        </span>

        <input
          type="text"
          className="participant-row__name"
          value={participant.name}
          onChange={(e) => onUpdateName(participant.id, e.target.value)}
          placeholder={`Người ${index + 1}`}
          aria-label={`Tên thành viên ${index + 1}`}
          maxLength={24}
        />

        <div className="participant-row__controls">
          <SketchButton
            variant="ghost"
            size="sm"
            iconOnly
            onClick={handleUseCurrentLocation}
            disabled={isLocating}
            title="Dùng vị trí hiện tại"
            aria-label={`Dùng vị trí hiện tại cho ${participant.name}`}
          >
            {isLocating ? (
              <Loader2 size={14} className="participant-row__spin" />
            ) : (
              <LocateFixed size={14} strokeWidth={2.1} />
            )}
          </SketchButton>

          <SketchButton
            variant={isPickingOnMap ? 'primary' : 'ghost'}
            size="sm"
            iconOnly
            onClick={() => onTogglePickOnMap(participant.id)}
            title={isPickingOnMap ? 'Đang chọn trên bản đồ (bấm để hủy)' : 'Chấm vị trí trên bản đồ'}
            aria-label={`Chấm vị trí trên bản đồ cho ${participant.name}`}
          >
            <Crosshair size={14} strokeWidth={2.1} />
          </SketchButton>

          {canRemove && (
            <SketchButton
              variant="ghost"
              size="sm"
              iconOnly
              onClick={() => onRemove(participant.id)}
              title="Xóa thành viên này"
              aria-label={`Xóa ${participant.name}`}
            >
              <Trash2 size={14} strokeWidth={2.1} />
            </SketchButton>
          )}
        </div>
      </div>

      <div className="participant-row__input-wrap">
        <SketchInput
          compact
          value={participant.address}
          onChange={(e) => {
            onUpdateAddressText(participant.id, e.target.value);
            setActiveIndex(0);
          }}
          onFocus={() => setIsFocused(true)}
          onBlur={() => window.setTimeout(() => setIsFocused(false), 160)}
          onKeyDown={handleKeyDown}
          placeholder="Nhập địa chỉ, tên đường hoặc dán tọa độ..."
          aria-label={`Địa chỉ của ${participant.name}`}
          rightSlot={
            participant.coords ? (
              <span
                className="participant-row__verified"
                title="Đã xác định tọa độ trên bản đồ"
              >
                <Check size={13} strokeWidth={2.6} />
              </span>
            ) : null
          }
        />

        <AddressAutocomplete
          open={showDropdown}
          isLoading={isSearching}
          suggestions={suggestions}
          activeIndex={activeIndex}
          onSelect={handleSelectSuggestion}
          onHoverIndex={setActiveIndex}
        />
      </div>
    </div>
  );
}
