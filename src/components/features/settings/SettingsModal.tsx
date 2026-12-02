import { useState } from 'react';
import { Database, KeyRound, ShieldCheck } from 'lucide-react';
import type { DataSource } from '../../../types';
import { Modal, SketchButton, SketchInput } from '../../ui';
import './SettingsModal.css';

export interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  dataSource: DataSource;
  googleApiKey: string;
  onSave: (nextSource: DataSource, nextApiKey: string) => void;
}

export function SettingsModal({
  open,
  onClose,
  dataSource,
  googleApiKey,
  onSave,
}: SettingsModalProps) {
  const [draftSource, setDraftSource] = useState<DataSource>(dataSource);
  const [draftKey, setDraftKey] = useState(googleApiKey);

  const handleSave = () => {
    const effectiveSource: DataSource =
      draftSource === 'google' && draftKey.trim().length > 0 ? 'google' : 'osm';
    onSave(effectiveSource, draftKey.trim());
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nguồn dữ liệu địa điểm"
      subtitle="Mặc định dùng OpenStreetMap miễn phí 100%, hoặc bật Google Places nếu bạn có API Key."
      width="sm"
    >
      <div className="settings-modal">
        <div className="settings-modal__options">
          <button
            type="button"
            className={`settings-modal__option ${
              draftSource === 'osm' ? 'settings-modal__option--active' : ''
            }`}
            onClick={() => setDraftSource('osm')}
          >
            <div className="settings-modal__option-head">
              <Database size={16} strokeWidth={2.2} />
              <strong>OpenStreetMap / Overpass (Miễn phí)</strong>
            </div>
            <p className="settings-modal__option-desc">
              Chạy ngay không cần API Key, không giới hạn thẻ thanh toán, kèm nút mở nhanh từng
              quán trên Google Maps.
            </p>
          </button>

          <button
            type="button"
            className={`settings-modal__option ${
              draftSource === 'google' ? 'settings-modal__option--active' : ''
            }`}
            onClick={() => setDraftSource('google')}
          >
            <div className="settings-modal__option-head">
              <KeyRound size={16} strokeWidth={2.2} />
              <strong>Google Maps Places API (Tùy chọn)</strong>
            </div>
            <p className="settings-modal__option-desc">
              Bổ sung số sao đánh giá, lượt bình luận và trạng thái đang mở cửa trực tiếp từ Google
              Maps.
            </p>
          </button>
        </div>

        {draftSource === 'google' && (
          <div className="settings-modal__key-box">
            <label className="settings-modal__label" htmlFor="wwm-google-key">
              Google Maps API Key (bật Maps JavaScript API + Places API (New))
            </label>
            <SketchInput
              id="wwm-google-key"
              type="password"
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="AIzaSy..."
              autoComplete="off"
            />
            <p className="settings-modal__privacy">
              <ShieldCheck size={14} strokeWidth={2.2} />
              <span>
                Key chỉ lưu cục bộ trong trình duyệt (hoặc cấu hình sẵn bằng{' '}
                <code>VITE_GOOGLE_MAPS_API_KEY</code> trong <code>.env.local</code>).
              </span>
            </p>
          </div>
        )}

        <div className="settings-modal__footer">
          <SketchButton variant="secondary" size="md" onClick={onClose}>
            Hủy
          </SketchButton>
          <SketchButton variant="primary" size="md" onClick={handleSave}>
            Lưu cài đặt
          </SketchButton>
        </div>
      </div>
    </Modal>
  );
}
