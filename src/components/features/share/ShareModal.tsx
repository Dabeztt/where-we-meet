import { useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Check, Copy, Download, Link2 } from 'lucide-react';
import type { FilterState, Participant, Venue } from '../../../types';
import { buildShareSummaryText, buildShareUrl } from '../../../utils/shareUrl';
import { Modal, SketchButton } from '../../ui';
import { SketchMeetupCard } from './SketchMeetupCard';
import './ShareModal.css';

export interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  participants: Participant[];
  filters: FilterState;
  venues: Venue[];
  selectedVenue: Venue | null;
}

export function ShareModal({
  open,
  onClose,
  participants,
  filters,
  venues,
  selectedVenue,
}: ShareModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [copiedMode, setCopiedMode] = useState<'url' | 'text' | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const shareUrl = useMemo(() => {
    if (!open) return '';
    return buildShareUrl(participants, filters, selectedVenue?.id ?? null);
  }, [open, participants, filters, selectedVenue?.id]);

  const summaryText = useMemo(() => {
    if (!open) return '';
    return buildShareSummaryText(venues, selectedVenue, shareUrl);
  }, [open, venues, selectedVenue, shareUrl]);

  const copyToClipboard = async (value: string, mode: 'url' | 'text') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedMode(mode);
      window.setTimeout(() => setCopiedMode(null), 2000);
    } catch {
      // Fallback for restricted clipboard environments
      const area = document.createElement('textarea');
      area.value = value;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      setCopiedMode(mode);
      window.setTimeout(() => setCopiedMode(null), 2000);
    }
  };

  const handleDownloadImage = async () => {
    if (!cardRef.current || isExporting) return;
    setIsExporting(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        pixelRatio: 2,
        backgroundColor: '#fffdf7',
        cacheBust: true,
      });
      const link = document.createElement('a');
      link.download = `where-we-meet-${selectedVenue ? selectedVenue.name.slice(0, 24).replace(/\s+/g, '-').toLowerCase() : 'card'}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Chia sẻ điểm hẹn cho nhóm"
      subtitle="Gửi đường link khôi phục nguyên bản đồ, sao chép danh sách hoặc tải ảnh tờ ghi chú."
      width="md"
    >
      <div className="share-modal">
        <div className="share-modal__preview">
          <SketchMeetupCard ref={cardRef} venue={selectedVenue} participants={participants} />
        </div>

        <div className="share-modal__actions">
          <SketchButton
            variant="primary"
            size="md"
            fullWidth
            onClick={handleDownloadImage}
            disabled={isExporting}
          >
            <Download size={15} strokeWidth={2.2} />
            <span>{isExporting ? 'Đang tạo ảnh PNG...' : 'Tải ảnh Tờ Note (PNG)'}</span>
          </SketchButton>

          <div className="share-modal__row">
            <SketchButton
              variant="sky"
              size="md"
              fullWidth
              onClick={() => copyToClipboard(shareUrl, 'url')}
            >
              {copiedMode === 'url' ? (
                <>
                  <Check size={15} strokeWidth={2.4} />
                  <span>Đã chép link</span>
                </>
              ) : (
                <>
                  <Link2 size={15} strokeWidth={2.2} />
                  <span>Sao chép link nhóm</span>
                </>
              )}
            </SketchButton>

            <SketchButton
              variant="secondary"
              size="md"
              fullWidth
              onClick={() => copyToClipboard(summaryText, 'text')}
            >
              {copiedMode === 'text' ? (
                <>
                  <Check size={15} strokeWidth={2.4} />
                  <span>Đã chép tóm tắt</span>
                </>
              ) : (
                <>
                  <Copy size={15} strokeWidth={2.2} />
                  <span>Chép tin nhắn</span>
                </>
              )}
            </SketchButton>
          </div>
        </div>

        <div className="share-modal__snippet">
          <span className="share-modal__snippet-label">Xem trước tin nhắn sao chép</span>
          <pre className="share-modal__pre">{summaryText}</pre>
        </div>
      </div>
    </Modal>
  );
}
