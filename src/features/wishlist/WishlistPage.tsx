// ============================================================
// WishlistPage — вкладка «Бажання»
// ============================================================
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMePerson, usePartnerQuery } from '@/features/_shared/useUsers';
import { useConfirm } from '@/providers/ConfirmProvider';
import { useToast } from '@/providers/ToastProvider';
import { EmptyState } from '@/components/ui/EmptyState';
import { Lightbox } from '@/components/ui/Lightbox';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabBar, type TabBarItem } from '@/components/ui/TabBar';
import { BubblesIcon } from '@/components/icons/WishIcon';
import { ListIcon } from '@/components/icons/UiIcon';
import { useSettledPending } from '@/lib/useSettledPending';
import { ArchiveGiftFormModal } from './ArchiveGiftFormModal';
import { GiftCompletionModal, type GiftCompletionDraft } from './GiftCompletionModal';
import { MoveWishModal } from './MoveWishModal';
import { WishArchive } from './WishArchive';
import { WishDetailsSheet } from './WishDetailsSheet';
import { WishFormModal } from './WishFormModal';
import { WishSpheres } from './WishSpheres';
import { WishlistGridCard } from './WishlistGridCard';
import { WishlistGridSkeleton, WishlistPageSkeleton } from './WishlistSkeleton';
import { newestFirst } from './wishlistBoardView';
import { effectiveWishMode, wishModes, type WishlistTab, type WishMode } from './wishlistModes';
import { partnerGenitive } from './partnerLabel';
import { useCreateManualArchiveGift } from './useWishlistArchive';
import { useQuickWishlistCompletion } from './useQuickWishlistCompletion';
import { useReceiveWish } from './useReceiveWish';
import { useWishlistViewPreference } from './useWishlistViewPreference';
import {
  useWishlistItems,
  useSecretWishlistItems,
  useSharedWishlistItems,
  useWishlistMutations,
  type WishFormPayload,
} from './useWishlist';
import type { WishlistItemV3 } from './wishlistRpc';
import './wishlist.css';

function requestedTab(value: string | null): WishlistTab {
  return value === 'partner' || value === 'shared' ? value : 'me';
}

function requestedWishId(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function emptyCopy(mode: WishMode, tab: WishlistTab): { title: string; hint: string } {
  if (tab === 'partner') {
    return { title: 'Тут поки немає бажань', hint: 'Нове бажання з’явиться тут одразу після додавання.' };
  }
  if (tab === 'shared') {
    return { title: 'Спільних мрій поки немає', hint: 'Подорож, враження або покупка на двох: додайте першу кнопкою вгорі.' };
  }
  return mode === 'secret'
    ? { title: 'Таємних бажань немає', hint: 'Партнер їх не бачить.' }
    : { title: 'Список порожній', hint: 'Додайте перше бажання кнопкою вгорі: вистачить посилання або назви.' };
}

export function WishlistPage() {
  const me = useMePerson();
  const toast = useToast();
  const {
    partner,
    isPending: partnerPending,
    isError: partnerError,
    refetch: refetchPartner,
  } = usePartnerQuery();
  const [searchParams] = useSearchParams();
  const tabFromUrl = requestedTab(searchParams.get('tab'));
  const archiveRequested = searchParams.get('archive') === '1';
  const notificationRequest = searchParams.get('notification');
  const archiveFocusWishId = requestedWishId(searchParams.get('wish'));
  const [selectedTab, setTab] = useState<WishlistTab>(tabFromUrl);
  /*
   * Пара з однієї людини (ADR-0230): нова пара, чий партнер ще не
   * приєднався. Це не помилка — вкладки партнера просто ще немає, а
   * «Мої» й «Спільні» працюють. Помилкою лишається лише збій запиту.
   */
  const solo = !partnerPending && !partnerError && partner === null;
  const tab: WishlistTab = solo && selectedTab === 'partner' ? 'me' : selectedTab;
  const [selectedMode, setMode] = useState<WishMode>(archiveRequested ? 'archive' : 'active');
  const [view, setView] = useWishlistViewPreference(tab);
  const actionLock = useRef(false);

  useEffect(() => { setTab(tabFromUrl); }, [tabFromUrl]);
  useEffect(() => {
    if (archiveRequested) setMode('archive');
  }, [archiveRequested, notificationRequest]);

  const isOwnTab = tab === 'me';
  const ownerId = tab === 'shared' ? null : isOwnTab ? me.id : (partner?.id ?? null);

  // All three active scopes load in parallel. This keeps tab counters accurate
  // and makes switching tabs instant without changing the RPC contract.
  const ownQuery = useWishlistItems(me.id);
  const secretQuery = useSecretWishlistItems(me.id);
  const partnerWishlistQuery = useWishlistItems(partner?.id ?? null);
  const sharedQuery = useSharedWishlistItems();

  const ownItems = ownQuery.data ?? [];
  const secretItems = secretQuery.data ?? [];
  const partnerItems = partnerWishlistQuery.data ?? [];
  const sharedItems = sharedQuery.data ?? [];
  const counts = {
    secret: secretItems.length,
    mine: partnerItems.filter((item) => item.reserved_by === me.id).length,
  };
  const modes = wishModes(tab, counts);
  const mode = effectiveWishMode(selectedMode, tab, counts);
  const archiveOpen = mode === 'archive';
  const isSecretMode = mode === 'secret';
  const activeQuery = tab === 'me'
    ? (isSecretMode ? secretQuery : ownQuery)
    : tab === 'partner'
      ? partnerWishlistQuery
      : sharedQuery;
  const items = tab === 'me'
    ? (isSecretMode ? secretItems : ownItems)
    : tab === 'partner'
      ? (mode === 'mine' ? partnerItems.filter((item) => item.reserved_by === me.id) : partnerItems)
      : sharedItems;
  const isPending = activeQuery.isPending;
  const isFetching = activeQuery.isFetching;
  const isError = activeQuery.isError;
  // Обидва скелети — за порогом. Хуки стоять ТУТ, а не біля місця
  // використання: нижче є ранній вихід (`if (partnerPending) return …`),
  // і хук після нього порушив би порядок виклику між рендерами.
  const partnerSkeletonVisible = useSettledPending(partnerPending);
  const gridSkeletonVisible = useSettledPending(isPending);
  const refetchItems = activeQuery.refetch;
  const visibleItems = newestFirst(items);

  const {
    save,
    remove,
    setReserved,
    markPurchased,
    fulfill,
    changeScope,
  } = useWishlistMutations(ownerId, isSecretMode);
  const quickFulfill = useQuickWishlistCompletion();
  const receive = useReceiveWish(partner?.id ?? null);
  const createManualGift = useCreateManualArchiveGift();
  const confirmDialog = useConfirm();

  const [editing, setEditing] = useState<WishlistItemV3 | null>(null);
  const [adding, setAdding] = useState(false);
  const [addingGift, setAddingGift] = useState(false);
  const [openedId, setOpenedId] = useState<number | null>(null);
  const [moving, setMoving] = useState<WishlistItemV3 | null>(null);
  const [completing, setCompleting] = useState<WishlistItemV3 | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);

  const mutationBusy =
    save.isPending
    || remove.isPending
    || setReserved.isPending
    || markPurchased.isPending
    || quickFulfill.isPending
    || receive.isPending
    || fulfill.isPending
    || changeScope.isPending;

  const runAction = async (action: () => Promise<void>) => {
    if (actionLock.current) return;
    actionLock.current = true;
    try {
      await action();
    } finally {
      actionLock.current = false;
    }
  };

  const submit = async (
    id: number | null,
    payload: WishFormPayload,
    scope: { owner: number; isShared: boolean; isSecret: boolean },
  ): Promise<void> => {
    try {
      await save.mutateAsync({
        id,
        payload,
        owner: scope.owner,
        isShared: scope.isShared,
        isSecret: scope.isSecret,
        expectedVersion: editing?.version ?? 0,
      });
      if (id === null) {
        // Нове бажання показуємо там, куди воно лягло.
        setTab(scope.isShared ? 'shared' : 'me');
        setMode(scope.isSecret ? 'secret' : 'active');
      }
    } catch (error) {
      if (id !== null && (error as Error).message.includes('wish_version_conflict')) {
        const refreshed = await refetchItems();
        const freshItem = (refreshed.data ?? []).find((item) => item.id === id);
        if (freshItem) setEditing(freshItem);
        toast.show('Партнер щойно оновив цю мрію. Ми завантажили актуальну версію.', 'warn');
        throw new Error('Перевір оновлені дані та збережи мрію ще раз.');
      }
      throw error;
    }
  };

  const onDelete = async (id: number) => {
    await runAction(async () => {
      if (await confirmDialog('Видалити бажання?')) await remove.mutateAsync(id);
    });
  };

  const onReserve = async (id: number, reserved: boolean) => {
    await runAction(async () => {
      if (!reserved && !(await confirmDialog('Скасувати планування цього подарунка?'))) return;
      await setReserved.mutateAsync({ id, reserved });
    });
  };

  const onPurchased = async (item: WishlistItemV3) => {
    await runAction(async () => {
      if (
        await confirmDialog(
          `Позначити «${item.title}» як куплений подарунок?\n\nПісля цього скасувати виконання вже не можна.`,
        )
      ) {
        await markPurchased.mutateAsync(item.id);
      }
    });
  };

  const onFulfill = async (item: WishlistItemV3) => {
    if (item.completion_mode === 'shared') {
      setCompleting(item);
      return;
    }

    await runAction(async () => {
      await quickFulfill.mutateAsync(item);
    });
  };

  const onReceived = async (item: WishlistItemV3) => {
    await runAction(async () => {
      if (
        await confirmDialog(
          `«${item.title}» вже подарували?\n\nБажання перейде у «Виконані» як подарунок партнера. Скасувати це не можна.`,
        )
      ) {
        await receive.mutateAsync(item);
      }
    });
  };

  const completeGift = async (draft: GiftCompletionDraft) => {
    if (!completing) return;
    await fulfill.mutateAsync({ item: completing, ...draft });
    setCompleting(null);
  };

  const isItemOwn = (item: WishlistItemV3) =>
    tab === 'shared' ? item.owner === me.id : isOwnTab;
  const canManageReservation = (item: WishlistItemV3) => item.reserved_by === me.id;

  // Не будуємо вкладку партнера до отримання фактичного іншого користувача.
  // Так у DOM ніколи не з'являється тимчасове «Бажання Партнера».
  //
  // Скелет перевіряється ПЕРШИМ, а завантаження другим: інакше приїзд
  // даних міняв би гілку цілком і мінімальний час показу не діяв би
  // (див. той самий висновок у `MemoriesPage`).
  if (partnerSkeletonVisible) return <WishlistPageSkeleton />;
  if (partnerPending) {
    return <section className="wishlist" aria-busy="true"><PageHeader title="Вішлист" /></section>;
  }

  if (partnerError) {
    return (
      <section className="wishlist">
        <PageHeader title="Вішлист" />
        <EmptyState
          title="Не вдалося відкрити вішлист"
          hint="Перевірте з’єднання й спробуйте ще раз."
          action={<button type="button" className="btn btn-secondary" onClick={() => void refetchPartner()}>Спробувати ще</button>}
        />
      </section>
    );
  }

  const tabs: TabBarItem<WishlistTab>[] = [
    {
      value: 'me',
      label: 'Мої',
      ...(!ownQuery.isPending && !ownQuery.isError ? { count: ownItems.length } : {}),
    },
    ...(partner ? [{
      value: 'partner' as const,
      label: partnerGenitive(partner.displayName),
      ...(!partnerWishlistQuery.isPending && !partnerWishlistQuery.isError
        ? { count: partnerItems.length }
        : {}),
    }] : []),
    {
      value: 'shared',
      label: 'Спільні',
      ...(!sharedQuery.isPending && !sharedQuery.isError ? { count: sharedItems.length } : {}),
    },
  ];

  const archiveOwnerId = tab === 'me' ? me.id : tab === 'partner' ? (partner?.id ?? null) : null;
  const opened = visibleItems.find((item) => item.id === openedId) ?? null;
  const showList = () => setView('grid');
  // У своїх виконаних додають не бажання, а подарунок, якого портал не застав.
  const addsOldGift = archiveOpen && isOwnTab;

  return (
    <section className="wishlist" aria-busy={(!archiveOpen && isPending) || mutationBusy}>
      <PageHeader
        title="Вішлист"
        action={(
          <button
            type="button"
            className="page-head__tool"
            aria-label={view === 'grid' ? 'Показати бульбашками' : 'Показати списком'}
            onClick={() => setView(view === 'grid' ? 'bubbles' : 'grid')}
          >
            {view === 'grid' ? <BubblesIcon size={22} /> : <ListIcon size={22} />}
          </button>
        )}
        add={{
          label: addsOldGift ? 'Додати давній подарунок' : 'Додати бажання',
          disabled: mutationBusy,
          onClick: () => (addsOldGift ? setAddingGift(true) : setAdding(true)),
        }}
      />

      <TabBar<WishlistTab> value={tab} onChange={setTab} items={tabs} />

      <div className="chip-row wl-modes" role="group" aria-label="Які бажання показати">
        {modes.map((option) => (
          <button
            key={option.value}
            type="button"
            className="chip"
            aria-pressed={option.value === mode}
            onClick={() => setMode(option.value)}
          >
            {option.label}
            {option.count !== undefined && <b>{option.count}</b>}
          </button>
        ))}
      </div>

      {archiveOpen ? (
        <WishArchive
          key={tab}
          scope={tab === 'shared' ? 'shared' : 'personal'}
          ownerId={archiveOwnerId}
          view={view}
          focusWishId={archiveFocusWishId}
          focusKey={notificationRequest}
          onShowAll={showList}
          onPhotoClick={setLightbox}
        />
      ) : gridSkeletonVisible ? (
        // Скелет попереду `isPending`: саме він тримає гілку, поки не вийде
        // мінімальний час показу, інакше кола блимали б на кожному заході.
        <div role="status" aria-live="polite" aria-label="Завантаження бажань">
          <WishlistGridSkeleton />
        </div>
      ) : isPending ? null : isError ? (
        <EmptyState
          title="Не вдалося завантажити бажання"
          hint="Перевірте з’єднання й спробуйте ще раз."
          action={(
            <button type="button" className="btn btn-secondary" disabled={isFetching} onClick={() => void refetchItems()}>
              {isFetching ? 'Повторюємо…' : 'Спробувати ще'}
            </button>
          )}
        />
      ) : visibleItems.length === 0 ? (
        <EmptyState {...emptyCopy(mode, tab)} />
      ) : view === 'grid' ? (
        <div className="wl-grid">
          {visibleItems.map((item) => (
            <WishlistGridCard
              key={item.id}
              item={item}
              {...(canManageReservation(item) && mode !== 'mine' ? { meta: 'Дарую я' } : {})}
              onOpen={() => setOpenedId(item.id)}
            />
          ))}
        </div>
      ) : (
        <WishSpheres
          label="Бажання"
          items={visibleItems.map((item) => ({
            id: item.id,
            title: item.title,
            priority: item.priority,
            // Перевагу має повне фото; вирізаний предмет — запасний, якщо
            // оригінал на сайті магазину вже не відкривається.
            photos: [item.image_url, item.processed_image_url].filter((src): src is string => Boolean(src)),
          }))}
          onOpen={setOpenedId}
          onShowAll={showList}
        />
      )}

      {opened && !archiveOpen && (
        <WishDetailsSheet
          key={opened.id}
          item={opened}
          isOwn={isItemOwn(opened)}
          canManageReservation={canManageReservation(opened)}
          busy={mutationBusy}
          onClose={() => setOpenedId(null)}
          onPhotoClick={setLightbox}
          onEdit={setEditing}
          onDelete={(id) => void onDelete(id)}
          onReserve={(id, reserved) => void onReserve(id, reserved)}
          onPurchased={(wish) => void onPurchased(wish)}
          onFulfill={(wish) => void onFulfill(wish)}
          onMove={setMoving}
          onReceived={partner ? (wish) => void onReceived(wish) : undefined}
        />
      )}

      {addingGift && (
        <ArchiveGiftFormModal
          partnerName={partner?.displayName ?? null}
          onClose={() => {
            if (!createManualGift.isPending) setAddingGift(false);
          }}
          onSubmit={async (payload) => { await createManualGift.mutateAsync(payload); }}
        />
      )}

      {(adding || editing) && (
        <WishFormModal
          key={editing ? `edit-${editing.id}-${editing.version}` : 'new-wish'}
          item={editing}
          defaultScope={tab === 'shared' ? 'shared' : 'me'}
          defaultSecret={isSecretMode}
          onClose={() => {
            setAdding(false);
            setEditing(null);
          }}
          onSubmit={submit}
          onPhotoClick={setLightbox}
        />
      )}

      {moving && (
        <MoveWishModal
          item={moving}
          partner={partner}
          saving={changeScope.isPending}
          onClose={() => {
            if (!changeScope.isPending) setMoving(null);
          }}
          onMove={async (owner, isShared) => {
            await changeScope.mutateAsync({ id: moving.id, owner, isShared });
          }}
        />
      )}

      {completing && (
        <GiftCompletionModal
          item={completing}
          saving={fulfill.isPending}
          onClose={() => {
            if (!fulfill.isPending) setCompleting(null);
          }}
          onSubmit={completeGift}
        />
      )}

      <Lightbox src={lightbox} onClose={() => setLightbox(null)} />
    </section>
  );
}
