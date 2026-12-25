// ============================================================
// Hero — новина, дні разом і найближчий план навколо артефакта.
// ------------------------------------------------------------
// Заголовок Головної — те, що змінилось у житті пари (`homeNews.ts`,
// ADR-0279). Лічильник днів стоїть у куті й лишається єдиним входом у
// «Наш шлях» (ADR-0037): дотик по днях розгортає небо напряму.
//
// Текст живе тут, а не в сцені: `.artifact-world` має `aria-hidden` (§48).
// ============================================================
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useCurrentUser } from '@/providers/AuthProvider';
import { usePartner } from '@/features/_shared/useUsers';
import { usePlans, usePlanTasks } from '@/features/plans/usePlans';
import { nextPlan, planWhen, readiness } from '@/features/plans/planModel';
import { openChronicle, useChronicle } from '@/features/chronicle/chronicleStore';
import { useWorldGrowth } from '@/features/world/growthChannel';
import { pickOne } from '@/lib/entropy';
import { plural } from '@/lib/plural';
import { useStartDate } from './useHome';
import { homeNews, newMemoryIds } from './homeNews';
import { daysBetween, nextAnniversaryLabel } from './homeUtils';
import { useNewMemoryDetails } from './useNewMemoryDetails';

const COMMON = ['Хай, бубос 💛', 'Привіт, пупс 🌸', 'Шо ти там, крошка? 😏'];
const PERSONAL: Record<string, string[]> = {
  Лєна: ['Привіт, Лєнок 🌷', 'Привіт, Лєнусік 💕', 'Привіт, Лєнчик ✨'],
  Діма: ['Як справи, Дімасік? 😎', 'Привіт, Дімонич 🤙'],
};

export function Hero() {
  const me = useCurrentUser();
  const startDate = useStartDate();
  const summary = useWorldGrowth()?.summary ?? null;
  const partner = usePartner();
  const plansQuery = usePlans();
  const plans = plansQuery.data ?? [];
  const hasChronicle = useChronicle().subject !== null;
  const today = useMemo(() => new Date(), []);
  const days = startDate ? daysBetween(startDate) : null;

  const memory = useNewMemoryDetails(useMemo(() => newMemoryIds(summary), [summary]));
  const news = homeNews({ growth: summary, memory, partner, plans, days, today });
  const plan = nextPlan(plans, today);
  const ready = readiness(usePlanTasks(plan?.id ?? null).data ?? []);

  const greeting = useMemo(() => {
    const pool = [...COMMON, ...(PERSONAL[me.name] ?? [])];
    // Випадковість тут — задум: привітання щоразу інше.
    return pickOne(pool) ?? COMMON[0]!;
  }, [me.name]);

  return (
    <>
      <div className="home-top">
        {days !== null && news.kind !== 'days' ? (
          <Link
            to="/journey"
            className="home-days"
            aria-label={`${days} ${plural(days, 'день', 'дні', 'днів')} разом. Відкрити «Наш шлях»`}
          >
            <b>{days.toLocaleString('uk-UA')}</b>
            <span>{plural(days, 'день', 'дні', 'днів')} разом</span>
          </Link>
        ) : <span />}
        {hasChronicle && (
          <button type="button" className="home-chronicle" onClick={openChronicle}>Історія росту</button>
        )}
      </div>

      <div className="home-news">
        <p className="home-greeting">{greeting}</p>
        <Link to={news.to} className="home-news-link">
          <h1>{news.title}</h1>
          {(news.detail ?? (news.kind === 'days' && startDate)) && (
            <p>{news.detail ?? nextAnniversaryLabel(startDate!)}</p>
          )}
        </Link>
        {plan && news.kind !== 'plan' && (
          <Link to={`/plans/${plan.id}`} className="home-next">
            <span className="home-next-title">{plan.title}</span>
            <span className="home-next-when">
              {planWhen(plan, today).split(',')[0]}
              {ready.total > 0 && ` · ${ready.done} з ${ready.total}`}
            </span>
          </Link>
        )}
      </div>
    </>
  );
}
