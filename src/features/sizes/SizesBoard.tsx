// ============================================================
// Вигляд «Замірів» (ADR-0290): манекен зі стрічкою, бирки й каблучки.
// Кожне число — кнопка «скопіювати»; скопійований обхват стрічка обіймає.
// ============================================================
import { useState } from 'react';
import { useToast } from '@/providers/ToastProvider';
import type { UserSizesRow } from '@/types';
import { FIGURE, TAPE_HEIGHT, halfPath, halfWidth, ringDiameter, tapePath } from './measureFigure';
import { readSize, sizeGroupsFor, type SizeField, type SizeGroup, type SizeKey } from './sizesModel';

/** Що на бирці найбільше: те, про що питають у магазині. */
const LEAD: readonly SizeKey[] = ['intl_size', 'shoe_eu', 'bra'];

interface Filled { field: SizeField; value: string }

function useCopy() {
  const toast = useToast();
  return async ({ field, value }: Filled) => {
    try {
      // Без одиниці: у пошуку магазину треба «38», а «38 см» там нічого не знайде.
      await navigator.clipboard.writeText(value);
      toast.show(`Скопійовано: ${value}`, 'success');
    } catch {
      toast.show(`Не вдалося скопіювати. ${field.label}: ${value}`);
    }
  };
}

const copyLabel = ({ field, value }: Filled) => `Скопіювати ${field.label.toLowerCase()}: ${value}`;

function Amount({ field, value }: Filled) {
  return <>{value}{field.unit && <span className="sizes-unit"> {field.unit}</span>}</>;
}

export function SizesBoard({ sizes, isFemale }: { sizes: UserSizesRow | null; isFemale: boolean }) {
  const groups = sizeGroupsFor(isFemale)
    .map((group) => ({
      group,
      rows: group.fields.flatMap((field): Filled[] => {
        const value = readSize(sizes, field.key);
        return value === null ? [] : [{ field, value }];
      }),
    }))
    .filter(({ rows }) => rows.length > 0);
  return (
    <>
      {groups.map(({ group, rows }) => {
        if (group.fields.some((field) => field.key === 'height')) return <Figure key={group.title} group={group} rows={rows} isFemale={isFemale} />;
        if (group.fields.some((field) => field.key === 'ring_ring')) return <Rings key={group.title} group={group} rows={rows} />;
        return <Tag key={group.title} group={group} rows={rows} />;
      })}
    </>
  );
}

function Figure({ group, rows, isFemale }: { group: SizeGroup; rows: Filled[]; isFemale: boolean }) {
  const copy = useCopy();
  const [measured, setMeasured] = useState<SizeKey | null>(null);
  const kind = isFemale ? 'female' : 'male';
  const height = rows.find(({ field }) => field.key === 'height');
  const girths = rows.filter(({ field }) => TAPE_HEIGHT[field.key] !== undefined);
  const { axis, width } = FIGURE;
  const measure = (row: Filled) => {
    setMeasured(row.field.key);
    void copy(row);
  };
  return (
    <section className="sizes-figure" aria-label={group.title}>
      <svg viewBox={`0 0 ${width} ${FIGURE.height}`} aria-hidden="true">
        <path className="sizes-stand" d={`M${axis} 256 V286 M${axis - 34} 288 Q${axis} 280 ${axis + 34} 288`} />
        <path className="sizes-form sizes-form--lit" d={halfPath(kind, -1)} />
        <path className="sizes-form" d={halfPath(kind, 1)} />
        <ellipse className="sizes-cap" cx={axis} cy="29" rx="14" ry="4.5" />
        {height && (
          <g className="sizes-tape" data-on={measured === 'height' || undefined}>
            <path d="M26 24 V288" pathLength={1} />
            {Array.from({ length: 23 }, (_, i) => <path key={i} className="sizes-tick" d={`M26 ${24 + i * 12} h${i % 5 === 0 ? 12 : 6}`} />)}
          </g>
        )}
        {girths.map(({ field }) => {
          const y = TAPE_HEIGHT[field.key]!;
          return (
            <g key={field.key} className="sizes-tape" data-on={measured === field.key || undefined}>
              <path d={tapePath(kind, y)} pathLength={1} />
              <path className="sizes-lead" d={`M${axis + halfWidth(kind, y) + 6} ${y} H226`} />
            </g>
          );
        })}
      </svg>
      {height && (
        <button type="button" className="sizes-mark sizes-mark--height" onClick={() => measure(height)} aria-label={copyLabel(height)}>
          <span className="sizes-label">{height.field.label}</span>
          <span className="sizes-value"><Amount {...height} /></span>
        </button>
      )}
      {girths.map((row) => (
        <button
          key={row.field.key}
          type="button"
          className="sizes-mark"
          style={{ top: `${(TAPE_HEIGHT[row.field.key]! / FIGURE.height) * 100}%` }}
          onClick={() => measure(row)}
          aria-label={copyLabel(row)}
        >
          <span className="sizes-label">{row.field.label}</span>
          <span className="sizes-value"><Amount {...row} /></span>
        </button>
      ))}
    </section>
  );
}

function Tag({ group, rows }: { group: SizeGroup; rows: Filled[] }) {
  const copy = useCopy();
  const lead = rows.find(({ field }) => LEAD.includes(field.key)) ?? rows[0]!;
  const rest = rows.filter((row) => row !== lead);
  return (
    <section className="sizes-tag">
      <h2 className="sizes-tag-title">{group.title}</h2>
      <button type="button" className="sizes-tag-lead" onClick={() => void copy(lead)} aria-label={copyLabel(lead)}>
        <span className="sizes-tag-number"><Amount {...lead} /></span>
        <span className="sizes-label">{lead.field.label}</span>
      </button>
      {rest.map((row) => (
        <button key={row.field.key} type="button" className="sizes-tag-row" onClick={() => void copy(row)} aria-label={copyLabel(row)}>
          <span className="sizes-label">{row.field.label}</span>
          <b><Amount {...row} /></b>
        </button>
      ))}
    </section>
  );
}

function Rings({ group, rows }: { group: SizeGroup; rows: Filled[] }) {
  const copy = useCopy();
  return (
    <section className="sizes-tag sizes-rings">
      <h2 className="sizes-tag-title">{group.title}</h2>
      <div className="sizes-rings-row">
        {rows.map((row) => {
          const size = ringDiameter(row.value);
          // Слово («середній») у каблучку не влазить: воно стає підписом.
          const inside = row.value.length <= 4;
          return (
            <button key={row.field.key} type="button" className="sizes-ring" onClick={() => void copy(row)} aria-label={copyLabel(row)}>
              <span className="sizes-ring-band" style={{ width: size, height: size }}>{inside && row.value}</span>
              {!inside && <b>{row.value}</b>}
              <span className="sizes-label">{row.field.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
