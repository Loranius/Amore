import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CELL_NOISE } from './cellNoise';
import { CROWN_SHADE_GLSL } from './crownShade';
import { createLakeSkyMaterial, createLakeWater } from './lake/lakeMaterials';

/*
 * Знімки власника 2026-12-26: хмари, порізані швами. Дробовий хеш давав різні
 * числа на різних відеочипах; цілочисельний — той самий усюди (ADR-0289).
 */
const SHADERS: [string, string][] = [
  ['небо вдень', createLakeSkyMaterial('day').fragmentShader],
  ['небо вночі', createLakeSkyMaterial('night', { colour: new THREE.Color(), strength: 1 }).fragmentShader],
  ['вода', (createLakeWater({ part: 'morning', mirror: null, isle: 1, level: 0, glow: new THREE.Color(), glowStrength: 0, everyFrame: false }).mesh.material as THREE.ShaderMaterial).fragmentShader],
  ['тінь крони', CROWN_SHADE_GLSL],
];

describe('шум сцени однаковий на кожному чипі', () => {
  it.each(SHADERS)('%s бере спільний цілочисельний шум', (_, shader) => {
    expect(shader).toContain(CELL_NOISE.trim());
  });

  it('дробових хешів у шейдерах діорами немає', () => {
    const files = readdirSync(__dirname, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name) && !name.includes('.test.'));
    const fragile = files.filter((name) => {
      const code = readFileSync(join(__dirname, name), 'utf8').replace(/^\s*\/\/.*$/gm, '');
      return /fract\(\s*sin\(|fract\([^;]*\d{2,}\.\d+/.test(code);
    });
    expect(fragile).toEqual([]);
  });

  it('небо не бере кут довкола напряму: такий шум рветься там, де коло замикається', () => {
    for (const [, shader] of SHADERS.slice(0, 2)) expect(shader).not.toMatch(/noise21\([^;]*(atan|turn|\baz\b)/);
  });
});
