import { useEffect, useId, type ReactNode } from 'react';
import { ModalClose } from '@/components/ui/ModalClose';
import { useModal } from '@/components/ui/useModal';
import './wishSheet.css';

/** Аркуш одного бажання — активного чи виконаного: фото, назва, дії внизу. */
export function WishSheet({ title, facts, price, media, closeLabel, onClose, children, footer }: {
  title: string;
  /** Тихий рядок над ціною: вага, стан, дата. */
  facts: readonly (string | null)[];
  price: number | null;
  media: ReactNode;
  closeLabel: string;
  onClose: () => void;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = useId();
  const { overlayProps, sheetRef } = useModal<HTMLDivElement>({ onClose });

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, []);

  return (
    <div className="modal-overlay" {...overlayProps}>
      <div ref={sheetRef} className="modal-sheet wish-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <ModalClose onClose={onClose} label={closeLabel} />
        <div className="wish-sheet__scroll">
          {media}
          <div className="wish-sheet__body">
            <h2 id={titleId} className="wish-sheet__title">{title}</h2>
            <p className="wish-sheet__facts">{facts.filter(Boolean).join(' · ')}</p>
            {price != null && <p className="wish-sheet__price">{price.toLocaleString('uk-UA')} ₴</p>}
            {children}
          </div>
        </div>
        {footer && <div className="modal-actions">{footer}</div>}
      </div>
    </div>
  );
}
