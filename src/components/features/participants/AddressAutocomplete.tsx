import { Loader2, MapPin } from 'lucide-react';
import type { AddressSuggestion } from '../../../types';
import './AddressAutocomplete.css';

export interface AddressAutocompleteProps {
  open: boolean;
  isLoading: boolean;
  suggestions: AddressSuggestion[];
  activeIndex: number;
  onSelect: (suggestion: AddressSuggestion) => void;
  onHoverIndex: (index: number) => void;
}

export function AddressAutocomplete({
  open,
  isLoading,
  suggestions,
  activeIndex,
  onSelect,
  onHoverIndex,
}: AddressAutocompleteProps) {
  if (!open) return null;

  return (
    <div className="autocomplete" role="listbox">
      {isLoading && suggestions.length === 0 ? (
        <div className="autocomplete__status">
          <Loader2 size={14} className="autocomplete__spinner" />
          <span>Đang tìm địa chỉ phù hợp...</span>
        </div>
      ) : suggestions.length === 0 ? (
        <div className="autocomplete__status">
          <span>Không thấy gợi ý. Bạn có thể bấm nút ghim để chấm trực tiếp trên bản đồ.</span>
        </div>
      ) : (
        <ul className="autocomplete__list">
          {suggestions.map((item, idx) => (
            <li key={item.id}>
              <button
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`autocomplete__item ${
                  idx === activeIndex ? 'autocomplete__item--active' : ''
                }`}
                onMouseDown={(event) => {
                  event.preventDefault();
                  onSelect(item);
                }}
                onMouseEnter={() => onHoverIndex(idx)}
              >
                <MapPin size={14} strokeWidth={2.2} className="autocomplete__icon" />
                <span className="autocomplete__text">
                  <span className="autocomplete__primary">{item.label}</span>
                  {item.secondary && (
                    <span className="autocomplete__secondary">{item.secondary}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
