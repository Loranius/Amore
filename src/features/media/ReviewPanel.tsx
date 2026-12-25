// ============================================================
// ReviewPanel — відгук (порт openReviewPanel)
// ------------------------------------------------------------
// Автор (хтось із пари) + оцінка 1–10 + коментар. Перемикання автора
// підтягує його поточні значення.
// ============================================================
import { useState } from 'react';
import { ModalClose } from '@/components/ui/ModalClose';
import { usePeople } from '@/features/_shared/useUsers';
import type { MediaItem } from '@/types';
import { reviewOf, type ReviewWho } from './useMedia';
import { useModal } from '@/components/ui/useModal';

interface ReviewPanelProps {
  item: MediaItem;
  /** Чий відгук відкрити першим — id людини пари. */
  preselect: ReviewWho;
  onClose: () => void;
  onSave: (v: { id: number; who: ReviewWho; rating: number | null; comment: string | null }) => void;
}

export function ReviewPanel({ item, preselect, onClose, onSave }: ReviewPanelProps) {
  const people = usePeople();
  const [who, setWho] = useState<ReviewWho>(preselect);
  const current = reviewOf(item, who);

  const [score, setScore] = useState<number | null>(current?.rating ?? null);
  const [comment, setComment] = useState(current?.comment ?? '');
  const { overlayProps, sheetRef } = useModal({ onClose });

  const switchWho = (w: ReviewWho) => {
    const next = reviewOf(item, w);
    setWho(w);
    setScore(next?.rating ?? null);
    setComment(next?.comment ?? '');
  };

  const save = () => {
    onSave({ id: item.id, who, rating: score, comment: comment.trim() || null });
    onClose();
  };

  return (
    <div
      className="modal-overlay"
      {...overlayProps}
    >
      <div ref={sheetRef} className="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="media-review-title">
        <ModalClose onClose={onClose} />
        <h2 id="media-review-title" className="modal-title">{item.title}</h2>

        <div className="form-field">
          <span>Чий відгук</span>
          <div className="chips">
            {people.map((person) => (
              <button
                key={person.id}
                type="button"
                className="chip"
                aria-pressed={who === person.id}
                onClick={() => switchWho(person.id)}
              >
                {person.displayName}
              </button>
            ))}
          </div>
        </div>

        <div className="form-field">
          <span>Оцінка</span>
          <div className="rate-number-row">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                className={`rate-num-btn${score === n ? ' active' : ''}`}
                aria-pressed={score === n}
                onClick={() => setScore(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <label className="form-field">
          <span>Коментар</span>
          <textarea
            id="media-review-comment"
            name="comment"
            rows={3}
            placeholder="Враження, думки…"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            style={{ resize: 'vertical' }}
          />
        </label>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Скасувати
          </button>
          <button type="button" className="btn" onClick={save}>
            Зберегти
          </button>
        </div>
      </div>
    </div>
  );
}
