import { useEffect, useRef, useState } from 'react';
import { ModalClose } from '@/components/ui/ModalClose';
import { FilePickerButton } from '@/components/ui/FilePickerButton';
import { normalizeToPreview } from '@/lib/images';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import {
  removeWishPhotoAssets,
  uploadWishPhoto,
} from './useWishlist';
import { isAmbiguousWishlistTransportError } from './wishlistFailurePolicy';
import type { ManualArchiveGiftPayload } from './wishlistArchiveMutations';
import { partnerGenitive } from './partnerLabel';
import './wishForm.css';
import { CloseIcon, ImageIcon } from '@/components/icons/UiIcon';
import { uuidV4 } from '@/lib/entropy';
import { useModal } from '@/components/ui/useModal';

interface ArchiveGiftFormModalProps {
  /** `null`, поки партнер не приєднався. */
  partnerName: string | null;
  onClose: () => void;
  onSubmit: (payload: ManualArchiveGiftPayload) => Promise<void>;
}

function todayInputValue(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function ArchiveGiftFormModal({
  partnerName,
  onClose,
  onSubmit,
}: ArchiveGiftFormModalProps) {
  const me = useCurrentUser();
  const toast = useToast();
  const requestIdRef = useRef(uuidV4());
  const saveLock = useRef(false);
  const [title, setTitle] = useState('');
  const [giftedOn, setGiftedOn] = useState(todayInputValue);
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [link, setLink] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);


  const { overlayProps, sheetRef } = useModal({ onClose, disabled: saving });

  const pickFile = async (file: File) => {
    if (saving) return;
    try {
      const normalized = await normalizeToPreview(file);
      setPendingFile(normalized.file);
      setPreviewSrc(normalized.previewSrc);
      setImageUrl('');
    } catch (error) {
      toast.show('Не вдалося обробити фото: ' + (error as Error).message);
    }
  };

  const clearPhoto = () => {
    if (saving) return;
    setPendingFile(null);
    setImageUrl('');
    setPreviewSrc(null);
  };

  const save = async () => {
    const normalizedTitle = title.trim();
    if (!normalizedTitle || !giftedOn || saving || saveLock.current) return;

    const normalizedLink = link.trim();
    const normalizedImageUrl = imageUrl.trim();
    if (normalizedLink && !isHttpUrl(normalizedLink)) {
      toast.show('Посилання на подарунок має починатися з http:// або https://.');
      return;
    }
    if (normalizedImageUrl && !isHttpUrl(normalizedImageUrl)) {
      toast.show('Посилання на фото має починатися з http:// або https://.');
      return;
    }

    const parsedPrice = price.trim() === '' ? null : Number(price);
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      toast.show('Вкажи коректну ціну або залиш поле порожнім.');
      return;
    }

    if (giftedOn > todayInputValue()) {
      toast.show('Дата подарунка не може бути в майбутньому.');
      return;
    }

    saveLock.current = true;
    setSaving(true);
    let uploadedPath: string | null = null;

    try {
      let resolvedImageUrl: string | null = normalizedImageUrl || null;
      if (pendingFile) {
        const uploaded = await uploadWishPhoto(pendingFile, me.id);
        uploadedPath = uploaded.path;
        resolvedImageUrl = uploaded.url;
      }

      await onSubmit({
        requestId: requestIdRef.current,
        title: normalizedTitle,
        description: description.trim() || null,
        link: normalizedLink || null,
        imageUrl: resolvedImageUrl,
        price: parsedPrice,
        giftedOn,
      });
      onClose();
    } catch (error) {
      if (uploadedPath && !isAmbiguousWishlistTransportError(error)) {
        await removeWishPhotoAssets([uploadedPath]);
      }
    } finally {
      saveLock.current = false;
      setSaving(false);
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
        aria-labelledby="archive-gift-modal-title"
        aria-busy={saving}
      >
        <ModalClose onClose={onClose} disabled={saving} />
        <h2 id="archive-gift-modal-title" className="modal-title">Давній подарунок</h2>
        <p className="modal-sub">
          Тобі{partnerName ? ` від ${partnerGenitive(partnerName)}` : ''}, ще до появи цього списку.
        </p>

        {previewSrc && (
          <div className="wm-sphere-preview">
            <img src={previewSrc} alt={`Попередній перегляд: ${title || 'подарунок'}`} />
          </div>
        )}

        <label className="form-field">
          <span>Назва</span>
          <input
            type="text"
            value={title}
            maxLength={160}
            disabled={saving}
            autoFocus
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>

        <label className="form-field">
          <span>День, коли його подаровано</span>
          <input
            type="date"
            value={giftedOn}
            max={todayInputValue()}
            disabled={saving}
            onChange={(event) => setGiftedOn(event.target.value)}
          />
        </label>

        <div className="wm-photo-actions">
          <FilePickerButton
            id="archive-gift-photo-file"
            className="btn btn-secondary"
            disabled={saving}
            onPick={(file) => void pickFile(file)}
          >
            <ImageIcon size={18} /> {previewSrc ? 'Змінити фото' : 'Обрати фото'}
          </FilePickerButton>
          {previewSrc && (
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={clearPhoto}>
              <CloseIcon size={16} /> Прибрати
            </button>
          )}
        </div>

        {pendingFile === null && (
          <label className="form-field">
            <span>Або посилання на фото</span>
            <input
              type="url"
              inputMode="url"
              placeholder="https://…"
              value={imageUrl}
              disabled={saving}
              onChange={(event) => {
                const value = event.target.value;
                setImageUrl(value);
                setPreviewSrc(value.trim() || null);
              }}
            />
          </label>
        )}

        <label className="form-field">
          <span>Чим запам’ятався</span>
          <textarea
            rows={3}
            maxLength={1000}
            value={description}
            disabled={saving}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>

        <label className="form-field">
          <span>Ціна, ₴</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={price}
            disabled={saving}
            onChange={(event) => setPrice(event.target.value)}
          />
        </label>

        <label className="form-field">
          <span>Посилання на подарунок</span>
          <input
            type="url"
            inputMode="url"
            placeholder="https://…"
            value={link}
            disabled={saving}
            onChange={(event) => setLink(event.target.value)}
          />
        </label>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" disabled={saving} onClick={onClose}>
            Скасувати
          </button>
          <button
            type="button"
            className="btn"
            disabled={saving || !title.trim() || !giftedOn}
            onClick={() => void save()}
          >
            {saving ? 'Зберігаємо…' : 'Додати'}
          </button>
        </div>
      </div>
    </div>
  );
}
