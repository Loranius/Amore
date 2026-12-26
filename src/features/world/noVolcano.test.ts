import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHOICE_ORDER } from '@/features/auth/islandsView';
import { SPECIES_SHAPE } from '@/features/onboarding/SweepSpecies';
import { HOME_ARTIFACT_LABELS } from '@/features/home/homeArtifact';

// ============================================================
// Вулкана на порталі більше нема (власник, 2026-12-25: «Прибрати»).
// Вибір виду живе в чотирьох місцях, і пропущене одне пропонувало б парі
// вид, якого сцена не вміє.
// ============================================================

const src = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8');

describe('види порталу: кристал і дерево', () => {
  it('реєстрація, головна й «Перше заповнення» пропонують ті самі два', () => {
    const kinds = ['crystal', 'tree'];
    expect([...CHOICE_ORDER]).toEqual(kinds);
    expect(Object.keys(HOME_ARTIFACT_LABELS)).toEqual(kinds);
    expect(Object.keys(SPECIES_SHAPE)).toEqual(kinds);
  });

  it('жоден екран порталу не вантажить вулкан і риф', () => {
    for (const path of [
      'features/world/ArtifactWorld.tsx',
      'features/auth/AuthIslands.tsx',
      'features/chronicle/ChronicleSheet.tsx',
      'features/chronicle/yearSpots.ts',
      'features/settings/ArtifactFormSection.tsx',
    ]) expect(src(path), path).not.toMatch(/volcano|\breef|вулкан/i);
  });
});
