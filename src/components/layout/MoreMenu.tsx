// ============================================================
// MoreMenu — мобільна шторка «Інші розділи» (порт #more-menu-overlay)
// ------------------------------------------------------------
// Відкриття/закриття з анімацією тепер керується класом `open` +
// CSS-transition (rAF-хаки старого openMoreMenu() більше не потрібні —
// монтуванням/станом керує React). Клік по бекдропу, по пункту або
// Escape — закриває. Перехід за пунктом робить <NavLink>, а onClose
// ховає шторку.
// ============================================================
import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { MORE_ITEMS, SETTINGS_ICON } from '@/app/nav';
import { useCoupleId } from '@/features/_shared/useCoupleId';
import { visibleNavItems } from '@/features/game/gameAccess';
import { ClosedMark } from '@/features/ai/ClosedMark';
import { cn } from '@/lib/utils';

interface MoreMenuProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}

export function MoreMenu({ open, onClose, onOpenSettings }: MoreMenuProps) {
  // «Гра» — лише для пари, для якої її зроблено (ADR-0236).
  const { coupleId } = useCoupleId();
  // Escape закриває. Блокування скролу фону — в Layout (там же .content).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div
      className={cn('more-menu-overlay', open && 'more-menu--open')}
      // Клік саме по підкладці (не по вмісту) — закриває.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-hidden={!open}
    >
      <div className="more-menu-sheet" role="dialog" aria-modal="true" aria-label="Інші розділи">
        <p className="more-menu-title">Інші розділи</p>

        <div className="more-menu-grid">
              {visibleNavItems(MORE_ITEMS, coupleId).map((i) => (
                <NavLink
                  key={i.to}
                  to={i.to}
                  end={i.end ?? false}
                  className="more-menu-item"
                  onClick={onClose}
                >
                  <span className="more-menu-icon" aria-hidden="true">
                    <i.Icon size={22} />
                  </span>
                  <span className="more-menu-label">{i.label}</span>
                  <ClosedMark path={i.to} />
                </NavLink>
              ))}
        <button
          type="button"
          className="more-menu-item"
          onClick={() => {
            onClose();
            onOpenSettings();
          }}
        >
          <span className="more-menu-icon" aria-hidden="true">
            <SETTINGS_ICON size={22} />
          </span>
          <span className="more-menu-label">Налаштування</span>
        </button>
        </div>

        <button type="button" className="btn btn-ghost more-menu-close" onClick={onClose}>
          Закрити
        </button>
      </div>
    </div>
  );
}
