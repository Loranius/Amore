import { useId } from 'react';
import { wholePercents, type YearCause, type YearStory } from '@/engine/species/grammar/yearStory';
import { KIND_TITLE, type Species } from './yearWords';

const ROW = 44;
const WIDTH = 124;
const AXIS = 48;
/** Скільки чорнила в шарі: записи зверху вниз світлішають, час — найтихіший. */
const INK = [66, 54, 44, 36, 30, 25, 21];
const TIME_INK = 13;

/**
 * Пів ширини малюнка на частці висоти `t` (0 — верх). Кристал — вістря й
 * призма, гілка — листок на черешку: обидва ріжуться рівними шарами.
 */
function halfWidth(species: Species, width: number, t: number, height: number): number {
  if (species === 'crystal') return (width / 2) * Math.min(1, (t * height) / (width * 0.72));
  return Math.max(2.5, t < 0.9 ? width * 0.5 * Math.sin(Math.PI * (t / 0.9) ** 0.8) : 0);
}

function outline(species: Species, width: number, height: number): string {
  if (species === 'crystal') {
    const shoulder = width * 0.72;
    return `M${AXIS - width / 2} ${height}V${shoulder}L${AXIS} 0L${AXIS + width / 2} ${shoulder}V${height}Z`;
  }
  const steps = Array.from({ length: 33 }, (_, i) => i / 32);
  const side = (sign: 1 | -1) => steps.map((t) => `${(AXIS + sign * (t === 0 ? 0 : halfWidth(species, width, t, height))).toFixed(1)} ${(t * height).toFixed(1)}`);
  return `M${side(1).join('L')}L${side(-1).reverse().join('L')}Z`;
}

/** Жилки листка: від середньої до країв, униз і вгору, як у справжнього. */
function veins(width: number, height: number): string {
  return [0.24, 0.38, 0.52, 0.66].flatMap((t) => [1, -1].map((sign) => `M${AXIS} ${(t + 0.09) * height}L${AXIS + sign * width * 0.42} ${(t - 0.05) * height}`)).join('') + `M${AXIS} 6V${height}`;
}

/**
 * Розріз року (ADR-0299): той самий кристал чи гілка шарами. Висота шару —
 * рівно та частка розміру, яку дала причина; рядок праворуч її називає.
 */
export function YearCut({ species, story, selected, onSelect }: {
  species: Species;
  story: YearStory;
  selected: YearCause | null;
  onSelect: (cause: YearCause) => void;
}) {
  const clip = useId();
  const { parts } = story;
  const percents = wholePercents(parts.map((p) => p.share));
  const height = Math.max(ROW * 4, ROW * parts.length);
  const row = height / parts.length;
  // Товстий рік і тут товщий: ширина — справжня пропорція, з розумними межами.
  const width = species === 'crystal' ? 34 + 14 * Math.min(2.4, story.crystal?.thicker ?? 1) : 74;

  let top = 0;
  const bands = parts.map((part, i) => {
    const band = { part, y: top, h: part.share * height, ink: part.cause === 'time' ? TIME_INK : INK[Math.min(i, INK.length - 1)]! };
    top += band.h;
    return band;
  });

  return (
    <div className="year-cut" style={{ height }}>
      <svg width={WIDTH} height={height} viewBox={`0 0 ${WIDTH} ${height}`} aria-hidden="true">
        <clipPath id={clip}><path d={outline(species, width, height)} /></clipPath>
        <g className="year-cut-body" clipPath={`url(#${clip})`}>
          {bands.map(({ part, y, h, ink }) => (
            <rect
              key={part.cause}
              x={0}
              y={y}
              width={WIDTH}
              height={Math.max(1, h - 1.5)}
              style={{ fill: part.cause === selected ? 'var(--select)' : `color-mix(in srgb, var(--text) ${ink}%, var(--surface))` }}
            />
          ))}
          {species === 'tree' && <path className="year-cut-veins" d={veins(width, height)} />}
          {species === 'crystal' && (
            <>
              <path d={`M${AXIS - width / 2} 0H${AXIS - width * 0.16}V${height}H${AXIS - width / 2}Z`} fill="#fff" opacity={0.16} />
              <path d={`M${AXIS + width * 0.26} 0H${AXIS + width / 2}V${height}H${AXIS + width * 0.26}Z`} fill="#000" opacity={0.14} />
            </>
          )}
        </g>
        {bands.map(({ part, y, h }, i) => (
          <path
            key={part.cause}
            className="year-cut-lead"
            data-on={part.cause === selected || undefined}
            d={`M${AXIS + halfWidth(species, width, (y + h / 2) / height, height) + 3} ${y + h / 2}L${WIDTH - 12} ${(i + 0.5) * row}H${WIDTH}`}
          />
        ))}
      </svg>
      <ul className="year-cut-rows">
        {parts.map((part, i) => (
          <li key={part.cause}>
            {part.cause === 'time' ? (
              <span className="year-cut-row"><span>Час</span><b>{percents[i]}%</b></span>
            ) : (
              <button type="button" className="year-cut-row" aria-pressed={selected === part.cause} onClick={() => onSelect(part.cause)}>
                <span>{KIND_TITLE[part.cause]} <i>{part.count}</i></span><b>{percents[i]}%</b>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
