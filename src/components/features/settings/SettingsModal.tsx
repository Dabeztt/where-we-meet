import { useState } from 'react';
import { Compass, ShieldCheck } from 'lucide-react';
import { Modal, SketchButton, SketchInput } from '../../ui';
import './SettingsModal.css';

export interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  tomtomApiKey: string;
  onSave: (nextTomTomKey: string) => void;
}

export function SettingsModal({
  open,
  onClose,
  tomtomApiKey,
  onSave,
}: SettingsModalProps) {
  const [draftKey, setDraftKey] = useState(tomtomApiKey);

  const handleSave = () => {
    onSave(draftKey.trim());
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cài đặt TomTom API Key"
      subtitle="Dùng TomTom Search & Routing API (miễn phí 2,500 lượt/ngày, không cần gắn thẻ)."
      width="sm"
    >
      <div className="settings-modal">
        <div className="settings-modal__option settings-modal__option--active">
          <div className="settings-modal__option-head">
            <Compass size={16} strokeWidth={2.2} />
            <strong>TomTom Search & Routing API</strong>
          </div>
          <p className="settings-modal__option-desc">
            Tạo key miễn phí tại <code>developer.tomtom.com/user/me/apps</code> và tích bật quyền{' '}
            <strong>Search API</strong> + <strong>Routing API</strong>.
          </p>
        </div>

        <div className="settings-modal__key-box">
          <label className="settings-modal__label" htmlFor="wwm-tomtom-key">
            TomTom API Key
          </label>
          <SketchInput
            id="wwm-tomtom-key"
            type="password"
            value={draftKey}
            onChange={(e) => setDraftKey(e.target.value)}
            placeholder="Dán TomTom API Key của bạn..."
            autoComplete="off"
          />
          <p className="settings-modal__privacy">
            <ShieldCheck size={14} strokeWidth={2.2} />
            <span>
              Key chỉ lưu cục bộ trong trình duyệt (hoặc cấu hình sẵn bằng{' '}
              <code>VITE_TOMTOM_API_KEY</code> trong file <code>.env.local</code>).
            </span>
          </p>
        </div>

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
