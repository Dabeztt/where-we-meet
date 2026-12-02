import { Compass, Settings, Share2 } from 'lucide-react';
import { SketchButton, SketchHighlighter } from '../../ui';
import './TopBar.css';

export interface TopBarProps {
  canShare: boolean;
  dataSourceLabel: string;
  onOpenShare: () => void;
  onOpenSettings: () => void;
}

export function TopBar({
  canShare,
  dataSourceLabel,
  onOpenShare,
  onOpenSettings,
}: TopBarProps) {
  return (
    <header className="top-bar">
      <div className="top-bar__brand">
        <span className="top-bar__logo" aria-hidden="true">
          <Compass size={20} strokeWidth={2.2} />
        </span>
        <div className="top-bar__title-group">
          <h1 className="top-bar__title">
            <SketchHighlighter type="highlight" color="#ffe169" padding={2}>
              Where We Meet
            </SketchHighlighter>
          </h1>
          <p className="top-bar__tagline">Tìm quán cà phê, ăn uống ở giữa cho nhóm bạn</p>
        </div>
      </div>

      <div className="top-bar__actions">
        <span className="top-bar__source" title="Nguồn dữ liệu địa điểm hiện tại">
          {dataSourceLabel}
        </span>
        <SketchButton
          variant="sky"
          size="sm"
          onClick={onOpenShare}
          disabled={!canShare}
          aria-label="Chia sẻ điểm hẹn"
        >
          <Share2 size={15} strokeWidth={2.1} />
          <span className="top-bar__btn-label">Chia sẻ</span>
        </SketchButton>
        <SketchButton
          variant="secondary"
          size="sm"
          iconOnly
          onClick={onOpenSettings}
          aria-label="Cài đặt nguồn dữ liệu"
          title="Cài đặt nguồn dữ liệu"
        >
          <Settings size={16} strokeWidth={2.1} />
        </SketchButton>
      </div>
    </header>
  );
}
