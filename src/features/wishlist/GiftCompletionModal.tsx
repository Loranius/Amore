import { useEffect, useRef, useState } from 'react';
import { ModalClose } from '@/components/ui/ModalClose';
import { FilePickerButton } from '@/components/ui/FilePickerButton';
import { normalizeToPreview } from '@/lib/images';
import { useToast } from '@/providers/ToastProvider';
import type { WishlistItemV3 } from './wishlistRpc';
import { CloseIcon, VideoIcon } from '@/components/icons/UiIcon';
import { CameraIcon } from '@/components/icons/NavIcon';
import {
  validateGiftMemoryPhoto,
  validateGiftMemoryVideo,
  type GiftMemoryFiles,
} from './giftMemory';
import { useModal } from '@/components/ui/useModal';
import './wishForm.css';

export interface GiftCompletionDraft extends GiftMemoryFiles {
  comment: string;
  idempotencyKey: string;
}

interface GiftCompletionModalProps {
  item: WishlistItemV3;
  saving: boolean;
  onClose: () => void;
  onSubmit: (draft: GiftCompletionDraft) => Promise<void>;
}

function fileSize(size: number): string {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} КБ`;
  return `${(size / (1024 * 1024)).toFixed(1)} МБ`;
}

export function GiftCompletionModal({
  item,
  saving,
  onClose,
  onSubmit,
}: GiftCompletionModalProps) {
  const toast = useToast();
  const isShared = item.completion_mode === 'shared';
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [video, setVideo] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const submitLock = useRef(false);
  const photoRequestVersion = useRef(0);
  // Один ключ живе весь час, поки відкрита модалка. Повтор після timeout
  // потрапить у той самий idempotent server operation, а не створить новий.
  const idempotencyKey = useRef(crypto.randomUUID());
  const { overlayProps, sheetRef } = useModal({ onClose, disabled: saving });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);


  useEffect(() => {
    return () => {
      if (videoPreview) URL.revokeObjectURL(videoPreview);
    };
  }, [videoPreview]);

  const pickPhoto = async (file: File) => {
    if (saving) return;
    const requestId = photoRequestVersion.current + 1;
    photoRequestVersion.current = requestId;

    try {
      validateGiftMemoryPhoto(file);
      const normalized = await normalizeToPreview(file);
      if (photoRequestVersion.current !== requestId) return;
      setPhoto(normalized.file);
      setPhotoPreview(normalized.previewSrc);
    } catch (error) {
      if (photoRequestVersion.current === requestId) toast.show((error as Error).message);
    }
  };

  const clearPhoto = () => {
    photoRequestVersion.current += 1;
    setPhoto(null);
    setPhotoPreview(null);
  };

  const pickVideo = (file: File) => {
    if (saving) return;
    try {
      validateGiftMemoryVideo(file);
      if (videoPreview) URL.revokeObjectURL(videoPreview);
      setVideo(file);
      setVideoPreview(URL.createObjectURL(file));
    } catch (error) {
      toast.show((error as Error).message);
    }
  };

  const clearVideo = () => {
    if (videoPreview) URL.revokeObjectURL(videoPreview);
    setVideo(null);
    setVideoPreview(null);
  };

  const submit = async () => {
    if (saving || submitLock.current) return;
    submitLock.current = true;
    try {
      await onSubmit({
        photo,
        video,
        comment: comment.trim(),
        idempotencyKey: idempotencyKey.current,
      });
    } catch {
      // useMutation already shows the grounded error toast. Keep the modal open
      // so the user can retry without losing files, comment or idempotency key.
      submitLock.current = false;
    }
  };

  return (
    <div
      className="modal-overlay"
      {...overlayProps}
    >
      <div
        ref={sheetRef}
        className="modal-sheet wm-editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gift-memory-title"
        aria-busy={saving}
      >
        <ModalClose onClose={onClose} disabled={saving} />
        <h2 id="gift-memory-title" className="modal-title">
          {isShared ? 'Мрію здійснено' : 'Подарунок вручено'}
        </h2>
        <p className="modal-sub">
          «{item.title}» перейде до виконаних. Фото, відео й кілька слів додавати не обов’язково.
        </p>

        {photoPreview && <img className="wm-moment" src={photoPreview} alt="Фото моменту" />}
        {videoPreview && <video className="wm-moment" src={videoPreview} controls playsInline preload="metadata" />}

        <div className="wm-photo-actions">
          <FilePickerButton
            id="gift-memory-photo"
            className="btn btn-secondary"
            disabled={saving}
            onPick={(file) => void pickPhoto(file)}
          >
            <CameraIcon size={18} /> {photo ? 'Змінити фото' : 'Фото'}
          </FilePickerButton>
          <FilePickerButton
            id="gift-memory-video"
            className="btn btn-secondary"
            accept="video/mp4,video/webm,video/quicktime,.mov"
            disabled={saving}
            onPick={pickVideo}
          >
            <VideoIcon size={18} /> {video ? 'Змінити відео' : 'Відео'}
          </FilePickerButton>
          {photo && (
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={clearPhoto}>
              <CloseIcon size={16} /> Прибрати фото
            </button>
          )}
          {video && (
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={clearVideo}>
              <CloseIcon size={16} /> Прибрати відео
            </button>
          )}
        </div>
        <p className="wm-hint">
          {video ? `Відео ${fileSize(video.size)}. ` : ''}Фото до 15 МБ, відео до 50 МБ. Бачите їх лише ви двоє.
        </p>

        <label className="form-field">
          <span>Кілька слів про момент</span>
          <textarea
            rows={3}
            maxLength={1000}
            value={comment}
            disabled={saving}
            placeholder={isShared ? 'Ми так довго про це мріяли' : 'Як усе було?'}
            onChange={(event) => setComment(event.target.value)}
          />
        </label>

        <p className="sr-only" role="status" aria-live="polite">
          {saving ? 'Зберігаємо спогад. Не закривай сторінку.' : ''}
        </p>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" disabled={saving} onClick={onClose}>
            Скасувати
          </button>
          <button type="button" className="btn" disabled={saving} onClick={() => void submit()}>
            {saving ? 'Зберігаємо…' : 'Зберегти'}
          </button>
        </div>
      </div>
    </div>
  );
}
