import { Box, Crosshair, Maximize2, Moon, Sun, X } from 'lucide-react';
import { SketchButton } from '../../ui';
import './MapControls.css';

export type MapTheme = 'light' | 'dark';

export interface MapControlsProps {
  theme: MapTheme;
  is3D: boolean;
  canFitBounds: boolean;
  pickingName: string | null;
  onToggleTheme: () => void;
  onToggle3D: () => void;
  onFitBounds: () => void;
  onCancelPicking: () => void;
}

export function MapControls({
  theme,
  is3D,
  canFitBounds,
  pickingName,
  onToggleTheme,
  onToggle3D,
  onFitBounds,
  onCancelPicking,
}: MapControlsProps) {
  return (
    <>
      {pickingName && (
        <div className="map-controls__pick-banner" role="status">
          <Crosshair size={15} strokeWidth={2.2} />
          <span>
            Bấm vào một điểm trên bản đồ để đặt vị trí cho <strong>{pickingName}</strong>
          </span>
          <SketchButton
            variant="ghost"
            size="sm"
            iconOnly
            onClick={onCancelPicking}
            aria-label="Hủy chọn trên bản đồ"
          >
            <X size={15} strokeWidth={2.2} />
          </SketchButton>
        </div>
      )}

      <div className="map-controls__stack" aria-label="Điều khiển bản đồ">
        <SketchButton
          variant="secondary"
          size="sm"
          iconOnly
          onClick={onToggleTheme}
          title={theme === 'light' ? 'Chuyển sang bản đồ tối' : 'Chuyển sang bản đồ sáng'}
          aria-label={theme === 'light' ? 'Chuyển sang bản đồ tối' : 'Chuyển sang bản đồ sáng'}
        >
          {theme === 'light' ? (
            <Moon size={15} strokeWidth={2.2} />
          ) : (
            <Sun size={15} strokeWidth={2.2} />
          )}
        </SketchButton>

        <SketchButton
          variant={is3D ? 'primary' : 'secondary'}
          size="sm"
          iconOnly
          onClick={onToggle3D}
          title={is3D ? 'Tắt góc nghiêng 3D' : 'Bật góc nghiêng 3D'}
          aria-label={is3D ? 'Tắt góc nghiêng 3D' : 'Bật góc nghiêng 3D'}
        >
          <Box size={15} strokeWidth={2.2} />
        </SketchButton>

        <SketchButton
          variant="secondary"
          size="sm"
          iconOnly
          onClick={onFitBounds}
          disabled={!canFitBounds}
          title="Căn khung hiển thị tất cả địa điểm"
          aria-label="Căn khung hiển thị tất cả địa điểm"
        >
          <Maximize2 size={15} strokeWidth={2.2} />
        </SketchButton>
      </div>
    </>
  );
}
