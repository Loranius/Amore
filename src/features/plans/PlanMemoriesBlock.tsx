// ============================================================
// Спогади виконаного плану.
// ------------------------------------------------------------
// Фото фізично живуть у центральному архіві `memories`, але цей блок
// завантажує лише ID, URL, дату й підпис фотографій поточного плану.
// Відв'язування не видаляє знімок із загального архіву.
// ============================================================
import { Photo } from '@/components/ui/Photo';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CloseIcon, PlusIcon } from '@/components/icons/UiIcon';
import { useCurrentUser } from '@/providers/AuthProvider';
import { MemoryUploadModal } from '@/features/memories/MemoryUploadModal';
import { formatMemoryDate } from '@/features/memories/memoriesDate';
import { useMemoriesMutations } from '@/features/memories/useMemories';
import {
  usePlanLinkedMemories,
  usePlanLinkMutations,
  usePlanLinks,
} from './usePlanLinks';
import type { PlanRow } from '@/types';
import { byCodePoint } from '@/engine/ordering';


function memoryDateForPlan(plan: PlanRow): string {
  return plan.completed_at?.slice(0, 10)
    ?? plan.start_date
    ?? new Date().toISOString().slice(0, 10);
}

/** Ширина картки спогада, CSS-пікселі: `Photo` просить у сховища саме стільки. */
const PLAN_MEMORY_CSS_WIDTH = 180;

export function PlanMemoriesBlock({
  plan,
  adding,
  onAddingChange,
}: {
  plan: PlanRow;
  adding: boolean;
  onAddingChange: (value: boolean) => void;
}) {
  const me = useCurrentUser();
  const { data: links = [], isPending: linksPending } = usePlanLinks();
  const memoryIds = useMemo(
    () => links
      .filter((link) => link.plan_id === plan.id && link.target_type === 'memory')
      .map((link) => link.target_id),
    [links, plan.id],
  );
  const {
    data: linkedMemories = [],
    isPending: linkedMemoriesPending,
  } = usePlanLinkedMemories(memoryIds);
  const { uploadForPlan } = useMemoriesMutations();
  const { unlink } = usePlanLinkMutations();

  const memories = useMemo(
    () => linkedMemories
      .slice()
      .sort((left, right) => byCodePoint(left.memory_date, right.memory_date) || left.id - right.id),
    [linkedMemories],
  );
  const pending = linksPending || (memoryIds.length > 0 && linkedMemoriesPending);

  return (
    <section aria-label="Спогади про план">
      <div className="plan-section-head">
        <h2 className="section-title">Спогади</h2>
        {memories.length > 0 && <Link to="/memories">Усі спогади</Link>}
      </div>

      {!pending && memories.length === 0 && (
        <p className="plan-note">Додайте фото й кілька слів. Вони з’являться і тут, і в «Спогадах».</p>
      )}
      {memories.length > 0 && (
        <ul className="plan-memories">
          {memories.map((memory) => (
            <li key={memory.id}>
              <Link to="/memories">
                {/* Через `Photo`: `photo_url` — оригінал зі сховища, а картка дрібна. */}
                <Photo
                  src={memory.photo_url}
                  cssWidth={PLAN_MEMORY_CSS_WIDTH}
                  alt={memory.caption ?? 'Фото з плану'}
                  loading="lazy"
                  fetchPriority="low"
                />
                {memory.caption && <b>{memory.caption}</b>}
                <small>{formatMemoryDate(memory.memory_date, memory.date_precision)}</small>
              </Link>
              <button
                type="button"
                className="plan-memory-unlink"
                aria-label="Відв’язати фото від плану"
                disabled={unlink.isPending}
                onClick={() => unlink.mutate({ planId: plan.id, targetType: 'memory', targetId: memory.id })}
              >
                <CloseIcon size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {!pending && (
        <button type="button" className={memories.length > 0 ? 'btn btn-secondary' : 'btn'} onClick={() => onAddingChange(true)}>
          <PlusIcon size={18} /> {memories.length > 0 ? 'Додати ще фото' : 'Додати спогад'}
        </button>
      )}

      {adding && (
        <MemoryUploadModal
          userId={me.id}
          busy={uploadForPlan.isPending}
          initialDate={memoryDateForPlan(plan)}
          title={`Спогад про «${plan.title}»`}
          description="Фото буде і в «Спогадах», і в цьому плані."
          submitLabel="Додати"
          onClose={() => {
            if (!uploadForPlan.isPending) onAddingChange(false);
          }}
          onSubmit={(input) => uploadForPlan.mutate(
            { planId: plan.id, input },
            { onSuccess: () => onAddingChange(false) },
          )}
        />
      )}
    </section>
  );
}
