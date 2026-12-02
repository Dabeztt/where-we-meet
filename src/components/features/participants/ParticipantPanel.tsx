import { ChevronDown, ChevronUp, Loader2, Plus, RotateCcw, Search, Users } from 'lucide-react';
import type { Coordinates, Participant, PresetGroup } from '../../../types';
import { PRESET_GROUPS } from '../../../utils/presets';
import { SketchBadge, SketchButton, SketchCard } from '../../ui';
import { ParticipantRow } from './ParticipantRow';
import './ParticipantPanel.css';

export interface ParticipantPanelProps {
  participants: Participant[];
  validCount: number;
  readyCount: number;
  canAdd: boolean;
  canRemove: boolean;
  collapsed: boolean;
  canCollapse: boolean;
  pickingParticipantId: string | null;
  isSearching: boolean;
  searchBias: Coordinates | null;
  tomtomApiKey?: string;
  onToggleCollapse: () => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onUpdateName: (id: string, name: string) => void;
  onUpdateAddressText: (id: string, address: string) => void;
  onSelectLocation: (id: string, address: string, coords: Coordinates) => void;
  onTogglePickOnMap: (id: string) => void;
  onApplyPreset: (preset: PresetGroup) => void;
  onClearAll: () => void;
  onFindMidpoint: () => void;
}

export function ParticipantPanel({
  participants,
  validCount,
  readyCount,
  canAdd,
  canRemove,
  collapsed,
  canCollapse,
  pickingParticipantId,
  isSearching,
  searchBias,
  tomtomApiKey,
  onToggleCollapse,
  onAdd,
  onRemove,
  onUpdateName,
  onUpdateAddressText,
  onSelectLocation,
  onTogglePickOnMap,
  onApplyPreset,
  onClearAll,
  onFindMidpoint,
}: ParticipantPanelProps) {
  const filledParticipants = participants.filter(
    (p) => p.coords !== null || p.address.trim().length > 0,
  );

  if (collapsed) {
    return (
      <SketchCard padding="sm" className="participant-panel participant-panel--collapsed">
        <div className="participant-panel__compact">
          <div className="participant-panel__compact-info">
            <div className="participant-panel__compact-head">
              <Users size={15} strokeWidth={2.2} />
              <span className="participant-panel__compact-title">
                Nhóm {filledParticipants.length} người
              </span>
              <SketchBadge tone="mint" mono>
                {validCount} điểm
              </SketchBadge>
            </div>

            <div className="participant-panel__chips">
              {filledParticipants.map((person, idx) => (
                <span key={person.id} className="participant-panel__member-chip">
                  <span
                    className="participant-panel__member-dot"
                    style={{ backgroundColor: person.color }}
                  />
                  <span>{person.name || `Người ${idx + 1}`}</span>
                </span>
              ))}
            </div>
          </div>

          <SketchButton
            variant="secondary"
            size="sm"
            onClick={onToggleCollapse}
            aria-label="Mở rộng để sửa địa chỉ"
          >
            <span>Sửa địa chỉ</span>
            <ChevronDown size={14} strokeWidth={2.2} />
          </SketchButton>
        </div>
      </SketchCard>
    );
  }

  return (
    <SketchCard tape="butter" padding="md" className="participant-panel">
      <div className="participant-panel__header">
        <div className="participant-panel__title-row">
          <Users size={17} strokeWidth={2.2} />
          <h2 className="participant-panel__title">Địa chỉ mọi người</h2>
          <SketchBadge tone={readyCount >= 2 ? 'mint' : 'neutral'} mono>
            {readyCount}/{participants.length}
          </SketchBadge>
        </div>

        <div className="participant-panel__header-actions">
          <button
            type="button"
            className="participant-panel__reset"
            onClick={onClearAll}
            title="Xóa toàn bộ địa chỉ"
          >
            <RotateCcw size={13} strokeWidth={2.2} />
            <span>Làm mới</span>
          </button>

          {canCollapse && (
            <button
              type="button"
              className="participant-panel__reset"
              onClick={onToggleCollapse}
              title="Thu gọn danh sách địa chỉ"
            >
              <span>Thu gọn</span>
              <ChevronUp size={14} strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>

      <div className="participant-panel__presets">
        <span className="participant-panel__presets-label">Thử nhanh 1 bấm:</span>
        {PRESET_GROUPS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="participant-panel__preset-pill"
            onClick={() => onApplyPreset(preset)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="participant-panel__list">
        {participants.map((person, idx) => (
          <ParticipantRow
            key={person.id}
            participant={person}
            index={idx}
            canRemove={canRemove}
            isPickingOnMap={pickingParticipantId === person.id}
            searchBias={searchBias}
            tomtomApiKey={tomtomApiKey}
            onUpdateName={onUpdateName}
            onUpdateAddressText={onUpdateAddressText}
            onSelectLocation={onSelectLocation}
            onTogglePickOnMap={onTogglePickOnMap}
            onRemove={onRemove}
          />
        ))}
      </div>

      <p className="participant-panel__helper">
        Gõ tên địa điểm rồi bấm tìm ngay, chọn từ gợi ý, hoặc bấm biểu tượng tâm ngắm để chấm trên
        bản đồ.
      </p>

      <div className="participant-panel__footer">
        <SketchButton variant="secondary" size="sm" onClick={onAdd} disabled={!canAdd}>
          <Plus size={15} strokeWidth={2.2} />
          <span>Thêm người ({participants.length}/10)</span>
        </SketchButton>

        <SketchButton
          variant="primary"
          size="md"
          onClick={onFindMidpoint}
          disabled={readyCount < 2 || isSearching}
          className="participant-panel__submit"
        >
          {isSearching ? (
            <>
              <Loader2 size={16} className="participant-panel__spin" />
              <span>Đang tìm điểm hẹn...</span>
            </>
          ) : (
            <>
              <Search size={16} strokeWidth={2.2} />
              <span>Tìm quán ở giữa</span>
            </>
          )}
        </SketchButton>
      </div>
    </SketchCard>
  );
}
