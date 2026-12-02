import { useState } from 'react';
import {
  Bike,
  Car,
  Coffee,
  Compass,
  CupSoda,
  Footprints,
  LayoutGrid,
  Route,
  Shuffle,
  SlidersHorizontal,
  Utensils,
  Wine,
} from 'lucide-react';
import type {
  FilterState,
  MidpointStrategy,
  TransportMode,
  VenueCategory,
  VenueSortBy,
} from '../../../types';
import { SketchButton, SketchCard } from '../../ui';
import './FilterBar.css';

export interface FilterBarProps {
  filters: FilterState;
  hasVenues: boolean;
  isShuffling: boolean;
  onChangeCategory: (category: VenueCategory) => void;
  onChangeRadius: (radiusMeters: number) => void;
  onChangeTransport: (mode: TransportMode) => void;
  onChangeStrategy: (strategy: MidpointStrategy) => void;
  onChangeSort: (sortBy: VenueSortBy) => void;
  onShuffle: () => void;
}

const CATEGORIES: Array<{ id: VenueCategory; label: string; icon: typeof Coffee }> = [
  { id: 'all', label: 'Tất cả', icon: LayoutGrid },
  { id: 'cafe', label: 'Cà phê', icon: Coffee },
  { id: 'food', label: 'Ăn uống', icon: Utensils },
  { id: 'drinks', label: 'Trà & Đồ uống', icon: CupSoda },
  { id: 'bar', label: 'Pub & Nhậu', icon: Wine },
];

const RADII = [
  { value: 500, label: '500m' },
  { value: 1000, label: '1km' },
  { value: 2000, label: '2km' },
  { value: 3000, label: '3km' },
];

export function FilterBar({
  filters,
  hasVenues,
  isShuffling,
  onChangeCategory,
  onChangeRadius,
  onChangeTransport,
  onChangeStrategy,
  onChangeSort,
  onShuffle,
}: FilterBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <SketchCard variant="warm" padding="sm" className="filter-bar">
      <div className="filter-bar__chips" role="group" aria-label="Loại hình quán">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = filters.category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              className={`filter-bar__chip ${active ? 'filter-bar__chip--active' : ''}`}
              onClick={() => onChangeCategory(cat.id)}
            >
              <Icon size={13} strokeWidth={2.2} />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      <div className="filter-bar__compact-row">
        <div className="filter-bar__radius" role="group" aria-label="Bán kính tìm kiếm">
          <span className="filter-bar__inline-label">Bán kính:</span>
          <div className="filter-bar__segment">
            {RADII.map((item) => (
              <button
                key={item.value}
                type="button"
                className={`filter-bar__seg-btn u-mono ${
                  filters.radiusMeters === item.value ? 'filter-bar__seg-btn--active' : ''
                }`}
                onClick={() => onChangeRadius(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          className={`filter-bar__adv-toggle ${
            showAdvanced ? 'filter-bar__adv-toggle--open' : ''
          }`}
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
        >
          <SlidersHorizontal size={13} strokeWidth={2.2} />
          <span>Tùy chỉnh</span>
        </button>
      </div>

      {showAdvanced && (
        <div className="filter-bar__advanced">
          <div className="filter-bar__group">
            <span className="filter-bar__label">Phương tiện (đường 1 chiều & né đường cấm)</span>
            <div className="filter-bar__segment">
              <button
                type="button"
                className={`filter-bar__seg-btn ${
                  filters.transportMode === 'motorcycle' ? 'filter-bar__seg-btn--active' : ''
                }`}
                onClick={() => onChangeTransport('motorcycle')}
              >
                <Bike size={13} strokeWidth={2.2} />
                <span>Xe máy</span>
              </button>
              <button
                type="button"
                className={`filter-bar__seg-btn ${
                  filters.transportMode === 'car' ? 'filter-bar__seg-btn--active' : ''
                }`}
                onClick={() => onChangeTransport('car')}
              >
                <Car size={13} strokeWidth={2.2} />
                <span>Ô tô</span>
              </button>
              <button
                type="button"
                className={`filter-bar__seg-btn ${
                  filters.transportMode === 'foot' ? 'filter-bar__seg-btn--active' : ''
                }`}
                onClick={() => onChangeTransport('foot')}
              >
                <Footprints size={13} strokeWidth={2.2} />
                <span>Đi bộ</span>
              </button>
            </div>
          </div>

          <div className="filter-bar__group">
            <span className="filter-bar__label">Cách tính điểm giữa</span>
            <div className="filter-bar__segment">
              <button
                type="button"
                className={`filter-bar__seg-btn ${
                  filters.midpointStrategy === 'fair-route' ? 'filter-bar__seg-btn--active' : ''
                }`}
                onClick={() => onChangeStrategy('fair-route')}
              >
                <Route size={13} strokeWidth={2.2} />
                <span>Đường đi thực tế</span>
              </button>
              <button
                type="button"
                className={`filter-bar__seg-btn ${
                  filters.midpointStrategy === 'geometric' ? 'filter-bar__seg-btn--active' : ''
                }`}
                onClick={() => onChangeStrategy('geometric')}
              >
                <Compass size={13} strokeWidth={2.2} />
                <span>Đường chim bay</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {hasVenues && (
        <div className="filter-bar__bottom">
          <label className="filter-bar__sort">
            <span className="filter-bar__inline-label">Sắp xếp:</span>
            <select
              className="filter-bar__select"
              value={filters.sortBy}
              onChange={(e) => onChangeSort(e.target.value as VenueSortBy)}
            >
              <option value="distance">Gần điểm giữa nhất</option>
              <option value="total-time">Tổng thời gian ngắn nhất</option>
              <option value="fairness">Thời gian đi đều nhau nhất</option>
            </select>
          </label>

          <SketchButton
            variant="lavender"
            size="sm"
            onClick={onShuffle}
            disabled={isShuffling}
            title="Chọn ngẫu nhiên 1 quán trong Top 6 gợi ý"
          >
            <Shuffle size={14} strokeWidth={2.2} />
            <span>{isShuffling ? 'Đang chọn...' : 'Chọn ngẫu nhiên'}</span>
          </SketchButton>
        </div>
      )}
    </SketchCard>
  );
}
