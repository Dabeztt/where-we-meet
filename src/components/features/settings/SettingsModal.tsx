import { useState } from 'react';
import { Compass, KeyRound, ShieldCheck } from 'lucide-react';
import type { DataSource } from '../../../types';
import { Modal, SketchButton, SketchInput } from '../../ui';
import './SettingsModal.css';

export interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  dataSource: DataSource;
  tomtomApiKey: string;
  googleApiKey: string;
  onSave: (nextSource: DataSource, nextTomTomKey: string, nextGoogleKey: string) => void;
}

export function SettingsModal({
  open,
  onClose,
  dataSource,
  tomtomApiKey,
  googleApiKey,
  onSave,
}: SettingsModalProps) {
  const [draftSource, setDraftSource] = useState<DataSource>(dataSource);
  const [draftTomTomKey, setDraftTomTomKey] = useState(tomtomApiKey);
  const [draftGoogleKey, setDraftGoogleKey] = useState(googleApiKey);

  const handleSave = () => {
    onSave(draftSource, draftTomTomKey.trim(), draftGoogleKey.trim());
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nguồn dữ liệu địa điểm"
      subtitle="Mặc định dùng TomTom Search API (miễn phí 2,500 lượt/ngày, không cần thẻ) hoặc Google Places API."
      width="sm"
    >
      <div className="settings-modal">
        <div className="settings-modal__options">
          <button
            type="button"
            className={`settings-modal__option ${
              draftSource === 'tomtom' ? 'settings-modal__option--active' : ''
            }`}
            onClick={() => setDraftSource('tomtom')}
          >
            <div className="settings-modal__option-head">
              <Compass size={16} strokeWidth={2.2} />
              <strong>TomTom Search API (Mặc định — Free)</strong>
            </div>
            <p className="settings-modal__option-desc">
              Dữ liệu quán xá thương mại phong phú tại Việt Nam (tới 100 quán/lần tìm), miễn phí
              2,500 lượt/ngày, không cần gắn thẻ thanh toán.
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
              Bổ sung số sao đánh giá và lượt bình luận trực tiếp từ Google Maps (cần bật Billing).
            </p>
          </button>
        </div>

        {draftSource === 'tomtom' && (
          <div className="settings-modal__key-box">
            <label className="settings-modal__label" htmlFor="wwm-tomtom-key">
              TomTom API Key (đã bật Search API)
            </label>
            <SketchInput
              id="wwm-tomtom-key"
              type="password"
              value={draftTomTomKey}
              onChange={(e) => setDraftTomTomKey(e.target.value)}
              placeholder="Dán TomTom API Key của bạn..."
              autoComplete="off"
            />
            <p className="settings-modal__privacy">
              <ShieldCheck size={14} strokeWidth={2.2} />
              <span>
                Key chỉ lưu cục bộ trong trình duyệt (hoặc dán vào{' '}
                <code>VITE_TOMTOM_API_KEY</code> trong file <code>.env.local</code>).
              </span>
            </p>
          </div>
        )}

        {draftSource === 'google' && (
          <div className="settings-modal__key-box">
            <label className="settings-modal__label" htmlFor="wwm-google-key">
              Google Maps API Key (bật Maps JavaScript API + Places API (New))
            </label>
            <SketchInput
              id="wwm-google-key"
              type="password"
              value={draftGoogleKey}
              onChange={(e) => setDraftGoogleKey(e.target.value)}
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
