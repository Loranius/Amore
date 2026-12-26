// ============================================================
// «Історія росту» — чому кожен рік виріс саме таким (ADR-0299).
// ------------------------------------------------------------
// Рік обирають на самому об'єкті: над кожним кристалом чи гілкою стоїть
// позначка. Камера підходить до нього, решта відступає в серпанок, а шторка
// показує розріз: скільки розміру дав час, скільки — записи кожного модуля, і
// які саме. Без обраного року — що ростуть усі роки разом.
//
// Нічого не вигадується: запис без назви показано датою й видом.
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/icons/UiIcon';
import { ModalClose } from '@/components/ui/ModalClose';
import { buildCrystalV2Model, type ActivityKind } from '@/engine/species/crystalV2/model';
import { chronicleTraces, type ChronicleTrace } from '@/engine/species/grammar/chronicle';
import { wholePercents, yearStories, type YearCause, type YearStory, type YearSubject } from '@/engine/species/grammar/yearStory';
import { buildTreeV2Model } from '@/engine/species/treeV2/model';
import { useArtifactForms } from '@/features/world/artifactForms';
import { chooseYear, closeChronicle, readChronicle, useChronicle } from './chronicleStore';
import { titleKey, useChronicleTitles, type TitleKey } from './useChronicleTitles';
import { YearCut } from './YearCut';
import { holdMark } from './yearMarks';
import { KIND_TITLE, SIZE_OF, dayLabel, periodLabel, verdict, wholeRows, yearTitle, yearTraits, type Species } from './yearWords';
import './chronicle.css';

const WHOLE: Record<Species, { title: string; hint: string; marks: string }> = {
  crystal: { title: 'Увесь кристал', hint: 'Кожен рік разом — окремий кристал. Торкніться його цифри, щоб побачити, з чого він виріс.', marks: 'Роки на кристалі' },
  tree: { title: 'Усе дерево', hint: 'Кожен рік разом — окрема гілка. Торкніться її цифри, щоб побачити, з чого вона виросла.', marks: 'Роки на дереві' },
};

const UNNAMED: Record<ActivityKind, string> = {
  memories: 'Фото',
  plans: 'Виконаний план',
  wishes: 'Виконане бажання',
  milestones: 'Віха',
  events: 'Подія',
  places: 'Місце на мапі',
  media: 'Переглянуте',
  daysOff: 'Спільний вихідний',
};

const PAGE = 12;

export function ChronicleSheet() {
  const chronicle = useChronicle();
  // Шторка й її запити живуть лише відкритими: закрита історія не тягне
  // з бази ні планів, ні архіву бажань.
  if (!chronicle.open || !chronicle.subject) return null;
  return <ChronicleBody />;
}

function ChronicleBody() {
  const chronicle = useChronicle();
  const { species, snapshot } = chronicle.subject!;
  const forms = useArtifactForms();

  const subject = useMemo<YearSubject>(() => (species === 'crystal'
    ? { species, model: buildCrystalV2Model(snapshot) }
    : { species, model: buildTreeV2Model(snapshot), form: forms.tree }), [snapshot, species, forms.tree]);
  const stories = useMemo(() => yearStories(subject, snapshot), [subject, snapshot]);
  const traces = useMemo(() => chronicleTraces(snapshot), [snapshot]);
  const titles = useChronicleTitles([snapshot.partners?.red, snapshot.partners?.blue]);
  const at = stories.findIndex((s) => s.year === chronicle.year);
  const story = stories[at];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (readChronicle().year === null) closeChronicle();
      else chooseYear(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Стрілки йдуть колом: увесь об'єкт, перший рік, … останній.
  const step = (by: 1 | -1) => {
    const next = (at + 1 + by + stories.length + 1) % (stories.length + 1);
    chooseYear(next === 0 ? null : stories[next - 1]!.year);
  };

  return (
    <>
      <div className="chronicle-marks" role="group" aria-label={WHOLE[species].marks}>
        {stories.map(({ year }) => (
          <button
            key={year}
            ref={(element) => holdMark(year, element)}
            type="button"
            className="chronicle-mark"
            aria-label={yearTitle(year)}
            aria-pressed={chronicle.year === year}
            onClick={() => chooseYear(year)}
          >
            <span>{year + 1}</span>
          </button>
        ))}
      </div>

      <section className="chronicle" role="dialog" aria-modal="false" aria-labelledby="chronicle-title">
        <header className="chronicle-head">
          <div className="chronicle-name">
            <h2 className="chronicle-title" id="chronicle-title" aria-live="polite">{story ? yearTitle(story.year) : WHOLE[species].title}</h2>
            {story && <p className="chronicle-when">{periodLabel(story)}</p>}
          </div>
          <button type="button" className="chronicle-step" onClick={() => step(-1)} aria-label="Попередній рік"><ChevronLeftIcon size={22} /></button>
          <button type="button" className="chronicle-step" onClick={() => step(1)} aria-label="Наступний рік"><ChevronRightIcon size={22} /></button>
          <ModalClose onClose={closeChronicle} label="Закрити історію росту" />
        </header>

        <div className="chronicle-page" key={story?.year ?? 'whole'}>
          {story
            ? <YearPage species={species} story={story} form={forms.tree} traces={traces} titles={titles} />
            : (
              <>
                <p className="chronicle-lead">{WHOLE[species].hint}</p>
                <h3 className="section-title">Що ростуть усі роки разом</h3>
                <dl className="chronicle-whole">
                  {wholeRows(subject).map(({ part, from }) => <div key={part}><dt>{part}</dt><dd>{from}</dd></div>)}
                </dl>
              </>
            )}
        </div>
      </section>
    </>
  );
}

function YearPage({ species, story, form, traces, titles }: {
  species: Species;
  story: YearStory;
  form: ReturnType<typeof useArtifactForms>['tree'];
  traces: readonly ChronicleTrace[];
  titles: ReadonlyMap<TitleKey, string>;
}) {
  // Одразу відкрите найвагоміше: заради нього сюди й прийшли.
  const [cause, setCause] = useState<YearCause | null>(() => (story.parts[0]?.cause === 'time' ? null : story.parts[0]?.cause ?? null));
  const percents = wholePercents(story.parts.map((p) => p.share));
  const traits = yearTraits(species, story, form);
  return (
    <>
      <p className="chronicle-lead">{verdict(species, story, 100 - percents.at(-1)!)}</p>
      {story.parts.length > 1 && (
        <>
          <h3 className="section-title">{SIZE_OF[species]}</h3>
          <YearCut species={species} story={story} selected={cause} onSelect={setCause} />
        </>
      )}
      {cause && cause !== 'time' && (
        <Records key={cause} kind={cause} traces={traces.filter((t) => t.kind === cause && t.year === story.year)} titles={titles} />
      )}
      {traits.length > 0 && (
        <>
          <h3 className="section-title">Що ще видно на {species === 'crystal' ? 'ньому' : 'ній'}</h3>
          <ul className="chronicle-traits">{traits.map((text) => <li key={text}>{text}</li>)}</ul>
        </>
      )}
    </>
  );
}

/** Записи модуля за рік; кілька фото одного спогаду — один рядок. */
function Records({ kind, traces, titles }: { kind: ActivityKind; traces: readonly ChronicleTrace[]; titles: ReadonlyMap<TitleKey, string> }) {
  const [limit, setLimit] = useState(PAGE);
  const rows = useMemo(() => {
    const out = new Map<string, { title: string; date: string; count: number }>();
    for (const trace of traces) {
      const title = titles.get(titleKey(trace.kind, trace.id)) ?? UNNAMED[trace.kind];
      const key = `${trace.date} ${title}`;
      const row = out.get(key);
      if (row) row.count += 1;
      else out.set(key, { title, date: trace.date, count: 1 });
    }
    return [...out.values()];
  }, [traces, titles]);
  return (
    <>
      <h3 className="section-title">{KIND_TITLE[kind]} цього року</h3>
      <ul className="chronicle-list">
        {rows.slice(0, limit).map(({ title, date, count }) => (
          <li key={`${date} ${title}`}>
            <span className="chronicle-item-title">{title}{count > 1 && <i> · {count} фото</i>}</span>
            <span className="chronicle-item-date">{dayLabel(date).replace(/ \d{4}$/, '')}</span>
          </li>
        ))}
      </ul>
      {rows.length > limit && (
        <button type="button" className="btn btn-secondary" onClick={() => setLimit((n) => n + PAGE)}>
          Показати ще {Math.min(PAGE, rows.length - limit)}
        </button>
      )}
    </>
  );
}
