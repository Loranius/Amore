// ============================================================
// «У чому ви хочете, щоб це росло?» — вибір виду в кінці проходу.
// ------------------------------------------------------------
// ЧОМУ САМЕ В КІНЦІ. Рішення власника: вибирати вид треба «на своїй
// історії», а не на порожньому екрані з трьома картинками. Тут це не
// метафора: сцена стоїть ПОЗАДУ сторінки модуля (`worldDim.css`), тож
// дотик по виду перемальовує справжній артефакт пари з їхніми
// справжніми роками — тими самими, які щойно заповнювали вище.
//
// ЧОМУ ПЕРЕМИКАЧ ТОЙ САМИЙ. `HomeArtifactSwitcher` уже вміє ці три
// варіанти, знає, що риф ще в розробці, і має ролі вкладок. Другий
// такий самий віджет розійшовся б із першим тихо — рівно так, як
// розійшлись би два запити портальних джерел (ADR-0077) чи дві копії
// правил геокодера (ADR-0079).
//
// ЧОМУ ЖОДНОГО НОВОГО СТАНУ. Вибір живе в `ArtifactWorldProvider` і
// переживає маршрут (ADR-0020). Якби прохід зберігав його СВОЇМ ключем,
// пара, яка обрала дерево тут, повернулась би на головну до кристала.
// ============================================================
import { HomeArtifactSwitcher } from '@/features/home/HomeArtifactSwitcher';
import { HOME_ARTIFACT_LABELS, type HomeArtifact } from '@/features/home/homeArtifact';
import { useArtifactWorld } from '@/features/world/artifactWorldContext';
import { canSwitchArtifact } from '@/features/home/artifactChoice';
import { useAuth } from '@/providers/AuthProvider';
import { plural } from '@/lib/plural';

/**
 * Чим види РІЗНЯТЬСЯ, одним рядком кожен.
 *
 * Спільне сказано окремо й один раз: рік стає одиницею в будь-якому з
 * них (виміряно — 4 роки дають 4, 12 років дають 12). Тому тут лише те,
 * що справді відрізняється: як ці одиниці стоять разом.
 */
export const SPECIES_SHAPE: Readonly<Record<HomeArtifact, string>> = {
  crystal: 'Роки стають окремими кристалами й сідають кільцями навколо головного.',
  tree: 'Роки стають гілками одного стовбура — знизу вгору, від першого до цьогорічного.',
  reef: 'Кожен рік — новий шар вулкана, і на ньому оселяються корали того року.',
};

interface SweepSpeciesProps {
  /** Скільки років уже має пара — те саме число, що й у смузі. */
  yearCount: number;
}

export function SweepSpecies({ yearCount }: SweepSpeciesProps) {
  const { artifact, selectArtifact } = useArtifactWorld();
  // Вид пара обрала при реєстрації; перемикати його може лише власник
  // (ADR-0234). Решта бачить, У ЧОМУ росте їхня історія, без вибору.
  const explorer = canSwitchArtifact(useAuth().user?.id);

  if (!explorer) {
    return (
      <section>
        <h2 className="section-title">У чому росте ваша історія</h2>
        <p className="sweep-said">
          <strong>{HOME_ARTIFACT_LABELS[artifact]}.</strong> {SPECIES_SHAPE[artifact]}
        </p>
      </section>
    );
  }

  return (
    <section>
      <h2 className="section-title">У чому ви хочете, щоб це росло?</h2>
      <p className="sweep-hint">
        {yearCount > 0
          ? `У вашій історії вже ${yearCount} ${partWord(yearCount)}, по одній на рік. Вид вирішує, як вони стоять разом.`
          : 'Кожен ваш рік стане окремою частиною. Вид вирішує, як вони стоять разом.'}
      </p>

      <HomeArtifactSwitcher value={artifact} onChange={selectArtifact} />

      <p className="sweep-said">
        <strong>{HOME_ARTIFACT_LABELS[artifact]}.</strong> {SPECIES_SHAPE[artifact]}
      </p>

      <p className="sweep-hint">Змінити можна будь-коли на головній: історія від цього не зникає.</p>
    </section>
  );
}

/** «частина / частини / частин» — правило спільне, слова свої. */
export const partWord = (count: number) => plural(count, 'частина', 'частини', 'частин');
