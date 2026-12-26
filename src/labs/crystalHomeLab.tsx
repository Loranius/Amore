// ============================================================
// Лабораторія Crystal Home — головна сцена кристала без входу.
// ------------------------------------------------------------
// Головна вимагає сесії Supabase, а пісочниця без ключів її не має; тоді
// сцену не можна ні зняти, ні оглянути Three.js DevTools. Тут — ТА САМА
// сцена: `PortalStage` із тими самими пропами камери й `CrystalHomeWorld`,
// який монтує й портал. Відрізняються лише джерела: синтетична пара
// (`labSnapshot`) замість бази.
//
//   /crystal-home-lab.html                    — 8 років, темна тема
//   /crystal-home-lab.html?years=2&theme=light
//   /crystal-home-lab.html?fill=12            — подій на рік
//   /crystal-home-lab.html?quality=low         — профіль пристрою: дзеркало озера (high | balanced | low | fallback)
//   /crystal-home-lab.html?noshadows          — без тіней (A/B, слабкий профіль)
//   /crystal-home-lab.html?gift=shared        — колір колонії: red (типово) | blue | shared | none (власний тон пари)
//   /crystal-home-lab.html?celebrate=memory,plan&at=2.4 — відгук на нове (ADR-0261); `at` зупиняє його на миті, с
//
// Сторінка не входить у збірку продукту: лише dev-сервер.
// ============================================================
import { useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { buildCrystalV2Geometry } from '@/engine/species/crystalV2/geometry';
import { buildCrystalV2Model } from '@/engine/species/crystalV2/model';
import { hash32 } from '@/engine/species/crystalV2/hash';
import { PortalStage } from '@/features/home/crystal3d/scene/PortalStage';
import { CrystalHomeWorld } from '@/features/home/crystal3d/v2/CrystalHomeWorld';
import { crystalV2Frame } from '@/features/home/crystal3d/v2/crystalV2Frame';
import { DIORAMA_FRAME_HEIGHT, dioramaIslandRadius } from '@/features/home/diorama/dioramaStyle';
import { dayTimeOf, partOfTheme, themeOfPart, type DayTime } from '@/lib/dayPart';
import type { CrystalMaterialQuality } from '@/engine/material/types';
import { labSnapshot, storySnapshot } from './labSnapshot';
import '@/index.css';

const NO_BEARINGS: readonly number[] = [];

// Тема сторінки — раз, до рендера: у тілі компонента це був би побічний ефект.
// `?hour=7.5` — пора доби (ADR-0295); без неї світла тема — день, темна — ніч.
const QUERY = new URLSearchParams(window.location.search);
const HOUR = QUERY.get('hour');
const TIME: DayTime = HOUR === null
  ? { part: partOfTheme(QUERY.get('theme') === 'light' ? 'light' : 'dark'), progress: 0 }
  : dayTimeOf(new Date(2026, 0, 1, Math.floor(Number(HOUR)), (Number(HOUR) % 1) * 60));
const THEME = themeOfPart(TIME.part);
document.documentElement.dataset.theme = THEME;

function Lab() {
  const params = new URLSearchParams(window.location.search);
  const years = Math.max(0, Number(params.get('years') ?? 8));
  const fill = Math.max(0, Number(params.get('fill') ?? 8));
  const theme = THEME;
  const quality = (params.get('quality') ?? 'high') as CrystalMaterialQuality;
  const built = useMemo(() => {
    // Колір — від того, хто виконує бажання (ADR-0293): `?gift=` фарбує всі
    // роки в один канал, `?story=` називає кожен рік окремо.
    const story = params.get('story');
    const lab = labSnapshot(years, fill);
    // `?month=07` — та сама історія в іншу пору року: острів її пам'ятає.
    const month = params.get('month');
    const base = month ? { ...lab, asOf: `${lab.asOf.slice(0, 5)}${month}-20` } : lab;
    const gift = params.get('gift') ?? 'red';
    const wishes = gift === 'shared' ? base.wishes : gift === 'none' ? [] : base.wishes?.map((wish) => ({
      ...wish,
      isShared: false,
      ownerId: (gift === 'red' ? base.partners.blue : base.partners.red) ?? null,
      fulfilledById: (gift === 'red' ? base.partners.red : base.partners.blue) ?? null,
    }));
    const model = buildCrystalV2Model(story ? storySnapshot(story) : wishes ? { ...base, wishes } : base);
    const geometry = buildCrystalV2Geometry(model);
    const frame = crystalV2Frame(geometry);
    return { model, geometry, frame, island: dioramaIslandRadius(frame.reach * 1.06) };
  }, [years, fill]);
  const { model, geometry, frame, island } = built;
  return (
    <div className="lab-stage" data-evolution-preview="ready" data-evolution-runtime="ready">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0.685, 7.1], fov: 42 }}
        gl={{ alpha: false, antialias: true }}
        shadows={params.has('noshadows') ? false : 'soft'}
      >
        <PortalStage
          seed={hash32(model.startDate)}
          theme={theme}
          quality={quality}
          reduceMotion={params.has('still')}
          artifactSceneRadius={Math.max(frame.reach, island * 0.95)}
          crystalsSceneRadius={Math.max(frame.reach, island * 0.95)}
          artifactSceneHeight={DIORAMA_FRAME_HEIGHT}
          veinBearings={NO_BEARINGS}
          veinReach={frame.geodeRadius}
          allowOrbit
          world="none"
        >
          <CrystalHomeWorld
            model={model}
            geometry={geometry}
            frame={frame}
            island={island}
            time={TIME}
            quality={quality}
            reduceMotion={params.has('still')}
            shadows={!params.has('noshadows')}
            {...(params.get('celebrate') ? { celebrate: params.get('celebrate')!.split(',') } : {})}
            {...(params.get('at') !== null ? { celebrateAt: Number(params.get('at')) } : {})}
          />
        </PortalStage>
      </Canvas>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Lab />);
