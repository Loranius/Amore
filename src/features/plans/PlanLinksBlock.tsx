// ============================================================
// Зв'язки плану: бажання, місця карти, спогади — і покупки.
// ============================================================
import { Photo } from '@/components/ui/Photo';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ModalClose } from '@/components/ui/ModalClose';
import { useModal } from '@/components/ui/useModal';
import { useCurrentUser } from '@/providers/AuthProvider';
import { usePartner } from '@/features/_shared/useUsers';
import { CloseIcon, GiftIcon, PlusIcon } from '@/components/icons/UiIcon';
import { CameraIcon, CartIcon } from '@/components/icons/NavIcon';
import { MapPinIcon } from '@/components/icons/MapIcon';
import { useSharedWishlistItems, useWishlistItems } from '@/features/wishlist/useWishlist';
import { useMapPins } from '@/features/memories/useMapPins';
import { useMemories } from '@/features/memories/useMemories';
import { formatMemoryDate } from '@/features/memories/memoriesDate';
import { useShoppingMutations } from '@/features/shopping/useShoppingItems';
import { isLinked, linksOfPlan, resolveLinks, type LinkCatalog } from './planLinkModel';
import { usePlanLinkMutations, usePlanLinks } from './usePlanLinks';
import type { PlanLinkTarget, PlanRow } from '@/types';

const TARGET_META: Record<PlanLinkTarget, {
  label: string;
  pick: string;
  to: string;
  Icon: typeof MapPinIcon;
}> = {
  wish: {
    label: 'Бажання',
    pick: 'Яке бажання?',
    to: '/wishlist',
    Icon: GiftIcon,
  },
  place: {
    label: 'Місце',
    pick: 'Яке місце?',
    // Карта більше не окремий розділ — вона другий вимір «Спогадів»
    // (ADR-0039), і відкривається значком ліворуч унизу галереї.
    to: '/memories',
    Icon: MapPinIcon,
  },
  memory: {
    label: 'Спогад',
    pick: 'Який спогад?',
    to: '/memories',
    Icon: CameraIcon,
  },
};

const TABS: PlanLinkTarget[] = ['wish', 'place', 'memory'];

/**
 * Каталоги (вішлист, карта, архів) важкі, тож вантажаться лише коли розділ
 * з'являється у видимій частині сторінки.
 */
export function PlanLinksBlock({ plan }: { plan: PlanRow }) {
  const rootRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (active) return;
    const node = rootRef.current;
    if (!node) return;
    if (!('IntersectionObserver' in window)) {
      setActive(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => { if (entries.some((entry) => entry.isIntersecting)) setActive(true); },
      { rootMargin: '160px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [active]);

  return (
    <section ref={rootRef} className="plan-links" aria-label="Пов’язане">
      <h2 className="section-title">Пов’язане</h2>
      {active && <PlanLinksContent plan={plan} />}
    </section>
  );
}

function PlanLinksContent({ plan }: { plan: PlanRow }) {
  const me = useCurrentUser();
  const partner = usePartner();
  const { data: links = [] } = usePlanLinks();
  const { link, unlink } = usePlanLinkMutations();

  const { data: myWishes = [] } = useWishlistItems(me.id);
  const { data: partnerWishes = [] } = useWishlistItems(partner?.id ?? null);
  const { data: sharedWishes = [] } = useSharedWishlistItems();
  const { data: pins = [] } = useMapPins();
  const { data: archive } = useMemories();

  // Аркуш додавання: спершу що саме, потім вибір або список покупок.
  const [adding, setAdding] = useState<'kind' | PlanLinkTarget | 'shopping' | null>(null);
  const picking = adding === 'kind' || adding === 'shopping' ? null : adding;

  const catalog = useMemo<LinkCatalog>(() => ({
    wish: new Map(
      [...myWishes, ...partnerWishes, ...sharedWishes].map((wish) => [
        wish.id,
        {
          title: wish.title,
          subtitle: wish.description,
          imageUrl: wish.image_url,
        },
      ]),
    ),
    place: new Map(pins.map((pin) => [
      pin.id,
      {
        title: pin.title,
        subtitle: [pin.city, pin.country].filter(Boolean).join(' · ') || null,
        imageUrl: pin.photo_url,
      },
    ])),
    memory: new Map(
      (archive?.photos ?? []).map((memory) => {
        const date = formatMemoryDate(memory.memory_date, memory.date_precision);
        return [
          memory.id,
          {
            title: memory.caption || date,
            subtitle: memory.caption ? date : null,
            imageUrl: memory.photo_url,
          },
        ];
      }),
    ),
  }), [myWishes, partnerWishes, sharedWishes, pins, archive]);

  const mine = linksOfPlan(plan, links);
  const resolved = resolveLinks(mine, catalog);

  const options = useMemo(() => {
    if (picking === null) return [];
    const all = catalog[picking];
    if (!all) return [];
    return [...all.entries()]
      .filter(([id]) => !isLinked(plan, picking, id, links))
      .map(([id, info]) => ({ id, ...info }));
  }, [picking, catalog, plan, links]);

  return (
    <>
      {resolved.length > 0 && (
        <ul className="plan-link-list">
          {resolved.map((item) => {
            const meta = TARGET_META[item.type];
            return (
              <li key={`${item.type}-${item.id}`}>
                <Link to={meta.to} className="plan-link">
                  <LinkThumb imageUrl={item.imageUrl} Icon={meta.Icon} />
                  <span><b>{item.title}</b><small>{meta.label}</small></span>
                </Link>
                <button
                  type="button"
                  className="plan-row-tool"
                  aria-label={`Відв'язати «${item.title}»`}
                  onClick={() => unlink.mutate({ planId: plan.id, targetType: item.type, targetId: item.id })}
                >
                  <CloseIcon size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button type="button" className="fold-row" onClick={() => setAdding('kind')}>
        <span>Додати бажання, місце чи покупку</span>
        <PlusIcon size={20} />
      </button>

      {adding !== null && (
        <LinkSheet
          title={adding === 'kind' ? 'Що додати до плану?' : adding === 'shopping' ? 'У покупки' : TARGET_META[adding].pick}
          onClose={() => setAdding(null)}
        >
          {adding === 'kind' && (
            <div className="plan-link-list">
              {TABS.map((type) => {
                const { Icon, label } = TARGET_META[type];
                return (
                  <button key={type} type="button" className="plan-link" onClick={() => setAdding(type)}>
                    <LinkThumb Icon={Icon} /><b>{label}</b>
                  </button>
                );
              })}
              <button type="button" className="plan-link" onClick={() => setAdding('shopping')}>
                <LinkThumb Icon={CartIcon} /><b>Покупка</b>
              </button>
            </div>
          )}

          {picking !== null && options.length === 0 && (
            <p className="modal-sub">
              {catalog[picking]?.size ? 'Усе звідси вже додано.' : 'Тут поки порожньо.'}
            </p>
          )}
          {picking !== null && options.length > 0 && (
            <div className="plan-link-list">
              {options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="plan-link"
                  onClick={() => {
                    link.mutate({ planId: plan.id, targetType: picking, targetId: option.id });
                    setAdding(null);
                  }}
                >
                  <LinkThumb imageUrl={option.imageUrl} Icon={TARGET_META[picking].Icon} />
                  <span><b>{option.title}</b>{option.subtitle && <small>{option.subtitle}</small>}</span>
                </button>
              ))}
            </div>
          )}

          {adding === 'shopping' && <ShoppingComposer plan={plan} onDone={() => setAdding(null)} />}
        </LinkSheet>
      )}
    </>
  );
}

function LinkSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { overlayProps, sheetRef } = useModal({ onClose });
  return (
    <div className="modal-overlay" {...overlayProps}>
      <div ref={sheetRef} className="modal-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <ModalClose onClose={onClose} />
        <h2 className="modal-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function LinkThumb({ imageUrl, Icon }: { imageUrl?: string | null | undefined; Icon: typeof MapPinIcon }) {
  return (
    <span className="plan-link-thumb" aria-hidden="true">
      <Icon size={20} />
      {imageUrl && (
        // Знімок пари зі сховища: `Photo` просить дрібний розмір, а не оригінал.
        <Photo
          src={imageUrl}
          cssWidth={56}
          alt=""
          loading="lazy"
          onError={(event) => { event.currentTarget.hidden = true; }}
        />
      )}
    </span>
  );
}

function ShoppingComposer({ plan, onDone }: { plan: PlanRow; onDone: () => void }) {
  const { add } = useShoppingMutations();
  const [text, setText] = useState('');
  const lines = text.split(/[,\n]/).map((line) => line.trim()).filter(Boolean);

  return (
    <form
      className="plan-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (lines.length === 0) return;
        // Кілька товарів ідуть одним повідомленням списком (ADR-0262).
        add.mutate(
          { lines: lines.map((title) => ({ title, qty: null, category: 'Інше' as const })), notify: true },
          { onSuccess: onDone },
        );
      }}
    >
      <label className="form-field">
        <span>Кожну річ з нового рядка або через кому</span>
        <textarea
          name="shopping"
          rows={4}
          value={text}
          placeholder="Термос, батарейки, сир"
          autoFocus
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <p className="modal-sub">Потраплять у спільний список покупок і житимуть там окремо від плану «{plan.title}».</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onDone}>Скасувати</button>
        <button type="submit" className="btn" disabled={lines.length === 0 || add.isPending}>
          Додати{lines.length > 1 && ` ${lines.length}`}
        </button>
      </div>
    </form>
  );
}
