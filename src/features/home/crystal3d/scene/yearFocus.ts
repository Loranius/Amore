// ============================================================
// Один рік у фокусі: решта героя відступає в серпанок (ADR-0299).
// ------------------------------------------------------------
// Кожна вершина несе номер свого власника: рік + 1, а 0 — те, що спільне для
// всіх років (головний кристал, стовбур). Решта не зникає й не сіріє — вона
// йде в колір обрію, як далекі гори: видно, що рік — частина цілого.
//
// Уніформи — ОДНІ на всі матеріали героя (той самий об'єкт), тож кора,
// листя й плоди відступають разом, одним записом на кадр.
// ============================================================
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { DayPart } from '@/lib/dayPart';
import { LAKE_SKY } from '@/features/home/diorama/lake/lakePalette';

export interface YearFocusUniforms {
  [name: string]: THREE.IUniform;
  /** x — власник у фокусі, y — попередній, z — наскільки фокус перейшов. */
  uYear: THREE.IUniform<THREE.Vector3>;
  uYearOn: THREE.IUniform<number>;
  uYearHaze: THREE.IUniform<THREE.Color>;
}

/** Без фокуса: матеріали, яких історія не торкається, малюють як завжди. */
export function yearFocusUniforms(part: DayPart = 'day'): YearFocusUniforms {
  return {
    uYear: { value: new THREE.Vector3(-1, -1, 1) },
    uYearOn: { value: 0 },
    uYearHaze: { value: new THREE.Color(LAKE_SKY[part].horizon) },
  };
}

/** Фрагмент шейдера; власника (`float`) передає той, хто його знає. */
export const YEAR_FOCUS_GLSL = /* glsl */ `
  uniform vec3 uYear;
  uniform float uYearOn;
  uniform vec3 uYearHaze;
  vec3 yearFocus(vec3 c, float owner) {
    float own = mix(1.0 - step(0.5, abs(owner - uYear.y)), 1.0 - step(0.5, abs(owner - uYear.x)), uYear.z);
    // Світло граней лишається, а їхній відтінок — ні: червоний камінь під
    // синім нічним обрієм став би фіолетовим.
    float light = dot(c, vec3(0.3, 0.5, 0.2));
    vec3 far = mix(vec3(light), uYearHaze * (0.5 + 0.75 * smoothstep(0.0, 0.7, light)), 0.76);
    return mix(c, far, uYearOn * (1.0 - own) * 0.96);
  }
`;

const FADE_S = 0.45;

/** Веде фокус плавно: увімкнути, перейти з року на рік, відпустити. */
export function useYearFocus(owner: number | null, part: DayPart, reduceMotion: boolean): YearFocusUniforms {
  const uniforms = useMemo(() => yearFocusUniforms(part), [part]);
  const wanted = useRef(owner);
  useEffect(() => {
    const year = uniforms.uYear.value;
    // З нічого — одразу на рік: переходити нема з чого.
    if (owner !== null) {
      if (uniforms.uYearOn.value === 0) year.set(owner, owner, 1);
      else if (year.x !== owner) year.set(owner, year.x, 0);
    }
    wanted.current = owner;
  }, [owner, uniforms]);
  useFrame((_, delta) => {
    const step = reduceMotion ? 1 : Math.min(delta, 0.1) / FADE_S;
    const on = uniforms.uYearOn;
    on.value = wanted.current === null ? Math.max(0, on.value - step) : Math.min(1, on.value + step);
    uniforms.uYear.value.z = Math.min(1, uniforms.uYear.value.z + step);
  });
  return uniforms;
}
