// ============================================================
// MemoriesPage — «Спогади», фотощоденник пари.
// ------------------------------------------------------------
// Один екран і один вхід. Попередня редакція давала три вигляди (стрічка /
// альбом / мозаїка), перемикач між ними й два різні входи додавання — і
// кожен із них показував ті самі фото інакше розкладеними. Модель теж була
// інша: одиницею архіву було ФОТО, згруповане по днях.
//
// Тепер одиниця — СПОГАД: назва, дата, місце, кілька слів і альбом знімків.
// Галерея — «політ» (ADR-0286): фото підіймаються з року внизу екрана,
// рік міняється каруселлю. Усе інше відкривається на власній сторінці.
//
// Полароїда тут більше немає (ADR-0248): грань «Фотографії» кристала тепер
// живлять фото самих спогадів, тож другий, безіменний шлях для фото став
// зайвим.
//
// У шапці дві кнопки: «+» створює спогад із нуля, значок карти відкриває
// той самий архів у другому вимірі — на мапі світу. Окремого модуля «Наша карта» більше немає (ADR-0039).
//
// Розподіл між сусідніми модулями, щоб ніхто не додав сюди зайвого:
// «Спогади» — що вже було; «Наш шлях» — віхи; «Плани» — чого ще хочеться.
// ============================================================
import { lazy, Suspense, useCallback, useState } from 'react';
import { useNavigate, useNavigationType } from 'react-router-dom';
import { pluralUA } from '@/lib/utils';
import { useSettledPending } from '@/lib/useSettledPending';
import { readGalleryPlace, writeGalleryPlace } from './memoriesPlace';
import { unseenFromPartner } from './memoryThread';
import { useSeenSince } from './useSeenSince';
import { useCurrentUser } from '@/providers/AuthProvider';
import { FoldedMapIcon } from '@/components/icons/ViewIcon';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { MemoryFlight } from './MemoryFlight';
import { MomentComposer } from './MomentComposer';
import { useMoments } from './useMoments';
import type { PlaceCandidate } from './momentPlace';
import './memories.css';

/*
 * Карта — окремий шматок збірки.
 *
 * MapLibre важить сотні кілобайт, і платити за них при кожному відкритті
 * галереї немає за що: більшість заходів у «Спогади» карти не потребує.
 * `lazy` тягне її рівно тоді, коли пара натиснула значок.
 */
const MemoriesMap = lazy(() =>
  import('./MemoriesMap').then((m) => ({ default: m.MemoriesMap })),
);

export function MemoriesPage() {
  const me = useCurrentUser();
  const navigate = useNavigate();
  const { data, isPending, isError, refetch, isFetching } = useMoments();
  const [composing, setComposing] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  /** Місце, з яким відкрити композер після вибору точки на карті. */
  const [fromMap, setFromMap] = useState<{ pinId: number | null; value: PlaceCandidate } | null>(null);
  // Хуки ДО ранніх виходів нижче: порядок виклику хуків між рендерами
  // мусить лишатись однаковим.
  const skeletonVisible = useSettledPending(isPending);

  /*
   * Місце в архіві (ADR-0251). Повертаючись «назад» зі спогаду, пара
   * опиняється там, де була, а не на початку року. Лише на «назад»
   * (`POP`): відкриті з меню, «Спогади» починаються з найновішого.
   */
  const navigationType = useNavigationType();
  const [startId] = useState(() => (
    navigationType === 'POP' ? readGalleryPlace(sessionStorageOrNull()) : null
  ));
  const keepPlace = useCallback((id: number) => writeGalleryPlace(sessionStorageOrNull(), id), []);
  const seenSince = useSeenSince(me.id);

  // Порядок гілок тут вирішує все, і це виміряно.
  //
  // Спершу було `if (isPending) { … skeletonVisible && <скелет> }` — тобто
  // зовнішню гілку обирало завантаження, а скелет лише ховався всередині.
  // Наслідок: щойно дані приїжджали, гілка мінялась ЦІЛКОМ, і мінімальний
  // час показу не діяв — на живому екрані скелет блимнув на 10 мс, тобто
  // рівно тим блиманням, яке поріг мав прибрати.
  //
  // Тепер зовнішню гілку обирає САМ скелет: поки він тримається, сторінка
  // показує його, навіть якщо дані вже є.
  if (skeletonVisible) {
    return (
      <section className="memories">
        <PageHeader title="Спогади" />
        <span className="mf-skeleton" aria-hidden="true" />
      </section>
    );
  }

  // Вікно очікування до порога: порожньо, але висота розділу вже своя.
  if (isPending) return <section className="memories" aria-busy="true" />;

  if (isError) {
    return (
      <section className="memories">
        <EmptyState
          title="Не вдалось завантажити спогади"
          hint="Перевірте звʼязок і спробуйте ще раз."
          action={(
          <button type="button" className="btn" onClick={() => void refetch()} disabled={isFetching}>
            {isFetching ? 'Пробую…' : 'Спробувати ще раз'}
          </button>
          )}
        />
      </section>
    );
  }

  const moments = data?.moments ?? [];
  const earliest = moments[moments.length - 1]?.memory_date;

  const header = (
    <PageHeader
      title="Спогади"
      meta={moments.length === 0
        ? 'Тут буде ваш фотощоденник'
        : `${moments.length} ${pluralUA(moments.length, ['спогад', 'спогади', 'спогадів'])}, ${data?.photoCount ?? 0} фото, від ${earliest?.slice(0, 4) ?? ''}`}
      action={(
        <button type="button" className="page-head__tool" onClick={() => setMapOpen(true)} aria-label="Карта спогадів">
          <FoldedMapIcon size={22} />
        </button>
      )}
      add={{ label: 'Новий спогад', onClick: () => { setFromMap(null); setComposing(true); } }}
    />
  );

  return (
    <section className="memories">
      {moments.length === 0 ? (
        <>
          {header}
          <EmptyState title="Ще жодного спогаду" hint="Додайте перше фото, дату й кілька слів." />
        </>
      ) : (
        <MemoryFlight
          moments={moments}
          unseen={unseenFromPartner(moments, me.id, seenSince)}
          startId={startId}
          onPlace={keepPlace}
        >
          {header}
        </MemoryFlight>
      )}

      {mapOpen && (
        <Suspense fallback={null}>
          <MemoriesMap
            places={data?.places ?? []}
            moments={moments}
            onClose={() => setMapOpen(false)}
            onCreate={(place) => {
              // Карта закривається, а обране місце їде в композер уже
              // заповненим: пара поставила точку саме для цього.
              setMapOpen(false);
              setFromMap({ pinId: null, value: place });
              setComposing(true);
            }}
            onOpenMoment={(id) => { setMapOpen(false); navigate(`/memories/${id}`); }}
          />
        </Suspense>
      )}

      {composing && (
        <MomentComposer
          userId={me.id}
          moments={moments}
          places={data?.places ?? []}
          {...(fromMap ? { initialPlace: fromMap } : {})}
          onClose={() => { setComposing(false); setFromMap(null); }}
        />
      )}
    </section>
  );
}

/** `sessionStorage`, якщо браузер його дає; приватний режим може кинути вже на доступі. */
function sessionStorageOrNull(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}
