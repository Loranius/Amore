// «Лазурний»: щось чорне повзе кахлями. Не нападає — прийшло поплавати.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { between, createRng } from '../../core/rng';
import type { Stage } from '../stage';
import type { FrameState } from '../types';
import { ease, Model, part, person, stand, type Egg, type Sculpted } from './model';

const SPOKES = 72, RINGS = 12, INK = 0.011;
/** Чорнило, а не шоколад: світло тут тепле. */
const BLACK = [0.5, 0.62, 1] as const;

/** Жива калюжа: коло, край якого щомиті інший, а щупальця то ростуть, то ховаються. Лежить у площині xy, пухне в +z. */
class Goo {
  readonly geometry = new THREE.BufferGeometry();
  private readonly position = new THREE.BufferAttribute(new Float32Array((SPOKES * RINGS + 1) * 3), 3);
  private readonly arms: readonly { readonly at: number; readonly thin: number; readonly long: number; readonly pace: number; readonly phase: number }[];

  constructor(seed: number) {
    const rng = createRng(seed), count = this.position.count, index: number[] = [];
    this.arms = Array.from({ length: 9 }, (_, i) => ({ at: (i / 9) * Math.PI * 2 + between(rng, -0.25, 0.25), thin: between(rng, 34, 70), long: between(rng, 0.35, 0.95), pace: between(rng, 0.5, 1.2), phase: between(rng, 0, 6) }));
    for (let s = 0; s < SPOKES; s += 1) {
      const next = (s + 1) % SPOKES;
      index.push(0, 1 + s, 1 + next);
      for (let r = 0; r < RINGS - 1; r += 1) {
        const a = 1 + r * SPOKES + s, b = 1 + r * SPOKES + next, c = a + SPOKES, d = b + SPOKES;
        index.push(a, c, d, a, d, b);
      }
    }
    this.position.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setIndex(index);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2).fill(0.5), 2));
    this.geometry.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(count * 4).map((_, i) => (i % 4 === 3 ? 0 : INK)), 4));
    this.geometry.setAttribute('aLight', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    // Край щомиті інший, а межа для відсікання одна, із запасом.
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
  }

  flow(time: number, size: number, thick: number, reach: number): void {
    const { position } = this;
    position.setXYZ(0, 0, 0, thick * (1 + Math.sin(time * 2.3) * 0.12));
    for (let s = 0; s < SPOKES; s += 1) {
      const a = (s / SPOKES) * Math.PI * 2;
      let edge = 1 + 0.10 * Math.sin(a * 3 + time * 0.9) + 0.07 * Math.sin(a * 5 - time * 1.4), arm = 0;
      for (const { at, thin, long, pace, phase } of this.arms) {
        const off = Math.atan2(Math.sin(a - at - Math.sin(time * 0.6 + phase) * 0.16), Math.cos(a - at - Math.sin(time * 0.6 + phase) * 0.16));
        arm += Math.exp(-off * off * thin) * long * (0.55 + 0.45 * Math.sin(time * pace + phase));
      }
      edge += arm * reach;
      for (let r = 0; r < RINGS; r += 1) {
        const t = (r + 1) / RINGS, far = t * edge * size;
        // Горбом посередині, валиком по краю: так лежить густе.
        const dome = Math.sqrt(Math.max(0, 1 - t * t)) * (0.62 + 0.38 * (1 - t)) + 0.10 * Math.sin(a * 4 + t * 9 - time * 2.6) * (1 - t) * t * 3;
        position.setXYZ(1 + r * SPOKES + s, Math.cos(a) * far, Math.sin(a) * far, thick * dome);
      }
    }
    position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}

const DRIPS = 1.6, POURED = 2.6, RISES = 2.8, STANDS = 4.8, HAILS = 5.2, DRESSES = 7, CAPPED = 7.9, RUNS = 9, EDGE = 10.7, SPLASH = 11.6, SWIMS = 12.6, DEEP = 21;
/** Край без води: тут воно гальмує й чекає. */
const BRINK = EDGE - 0.35;

/** `rim` — скільки метрів від стіни до води, `floor` — де ступати на дні, `filled` — чи дійшла до нього вода. */
export function ooze(stage: Stage, pack: Sculpted, at: Spot, yaw: number, rim: number, floor: number, filled: (frame: FrameState) => boolean): Egg {
  const group = stand(stage, at, yaw);
  const wet = { epoch: 'then', map: stage.white, flat: true, double: true, gloss: true, paint: BLACK } as const;
  const wall = new Goo(13), pool = new Goo(29), crawling = new THREE.Group(), puddle = new THREE.Group(), eyes = new THREE.Group();
  group.add(crawling, puddle);
  puddle.rotation.x = -Math.PI / 2;
  crawling.add(eyes);
  stage.dressed(wall.geometry, wet, crawling);
  stage.dressed(pool.geometry, wet, puddle);
  stage.dressed(new Model().ball(0xf3f4ec, 0.062, { at: [-0.10, 0, 0], scale: [0.86, 1.12, 0.5], turn: [0, 0, 0.18] }).ball(0xf3f4ec, 0.062, { at: [0.10, 0, 0], scale: [0.86, 1.12, 0.5], turn: [0, 0, -0.18] }).build(false), { epoch: 'then', map: stage.white, flat: true }, eyes);

  const guest = person(stage, pack, 'ooze', group, [0, 0, 0, 1.12], { gloss: true, paint: BLACK });
  const worn = part(stage, pack, 'ooze/cap', guest.root, { gloss: true });
  const left = new THREE.Group();
  group.add(left);
  stage.dressed(pack.geometry('ooze/cap'), { epoch: 'then', map: stage.grain, flat: true, double: true }, left);
  const drops = new THREE.Group(), rng = createRng(77), spray = new Model();
  for (let i = 0; i < 40; i += 1) {
    const a = between(rng, 0, Math.PI * 2), far = between(rng, 0.25, 1);
    spray.ball(i % 3 ? 0x9fdfe6 : 0x14151c, between(rng, 0.02, 0.055), { at: [Math.cos(a) * far, between(rng, 0.2, 1.5) * (1.15 - far * 0.6), Math.sin(a) * far] });
  }
  stage.dressed(spray.build(false), { ...wet, double: false, paint: [1, 1, 1] }, drops);
  group.add(drops);

  const STAND = 1.0, dive = rim + 1.3;
  /** Скільки вже чекає на воду, і його власний час відтоді, як дочекалось. */
  let waits = 0, own = -1;
  return {
    id: 'laz-blob',
    update(frame, taken) {
      const { time, dt } = frame;
      let since = taken;
      if (own >= 0) since = own += dt;
      else if (taken >= BRINK && (waits > 0 || !filled(frame))) {
        // У порожню ванну ніхто не стрибає: сідає на край і чекає, доки місце оживе.
        waits += dt;
        since = BRINK;
        if (filled(frame)) own = BRINK;
      }
      const dry = own < 0 && waits > 0 ? waits : 0;
      // ── Стіна ──
      const melt = ease(since, 0.5, POURED), wide = 0.46 * (1 - melt * 0.55);
      crawling.visible = since < POURED;
      if (crawling.visible) {
        const crawl = Math.sin(time * 0.33) * 0.42;
        crawling.position.set(crawl * (1 - melt), 1.38 + Math.sin(time * 0.47) * 0.16 - melt * 1.3, 0.012);
        crawling.scale.set(1 + melt * 0.5, 1 + Math.sin(melt * Math.PI) * 0.9, 1);
        wall.flow(time * 1.25, wide, 0.115, 0.95);
        // Кліпає, а помітивши фотоапарат — вирячується.
        const blink = Math.sin(time * 1.1) > 0.97 ? 0.1 : 1, startled = ease(since, 0, 0.3);
        eyes.position.set(Math.sin(time * 0.8) * 0.05, 0.08, 0.125);
        eyes.scale.set(1 + startled * 0.35, blink * (1 + startled * 0.5), 1);
        eyes.visible = melt < 0.7;
      }
      // ── Калюжа, а з неї — на весь зріст ──
      const grown = ease(since, DRIPS, POURED + 0.3) * (1 - ease(since, STANDS - 0.6, STANDS + 0.6));
      puddle.visible = grown > 0.01;
      if (puddle.visible) {
        puddle.position.set(0, 0.012, 0.25 + ease(since, DRIPS, POURED + 0.3) * (STAND - 0.25));
        pool.flow(time * 1.6, 0.62 * grown + 0.01, 0.10 * grown, 0.55);
      }
      const { root, armR, armL, legR, legL } = guest;
      const swims = since > SWIMS, under = since > SPLASH && !swims;
      root.visible = since > RISES && since < DEEP && !under;
      const cap = ease(since, CAPPED, CAPPED + 0.2);
      worn.visible = cap > 0;
      worn.scale.setScalar(0.6 + cap * 0.4);
      left.visible = since > DEEP + 1;
      left.position.set(1.6, -0.02, rim - 0.75);
      left.rotation.set(0, 0.6, 0);
      drops.visible = since > SPLASH - 0.1 && since < SPLASH + 1.2;
      const thrown = Math.max(0, since - SPLASH + 0.1);
      drops.position.set(0, -0.35 + thrown * 2.1 - thrown * thrown * 2.6, dive);
      drops.scale.setScalar(0.5 + thrown * 1.1);
      if (!root.visible) return;

      if (swims) {
        // Пішки дном: над водою самі плечі.
        const t = since - SWIMS, away = Math.min(1, t / (DEEP - SWIMS)), sink = ease(since, DEEP - 1.8, DEEP);
        const step = Math.sin(t * 4.2) * 0.35, side = Math.sin(t * 2.1);
        root.position.set(6.2 * away, floor + 0.28 * away + Math.sin(t * 2.1) * 0.05 - sink * 2.2 - (1 - ease(t, 0, 0.8)) * 1.2, dive + 1.4 + away * 1.8);
        root.rotation.set(0, THREE.MathUtils.lerp(0, 1.25, ease(t, 0.6, 2)), side * 0.05);
        armR.rotation.set(-1.45 + side * 0.4, 0, -0.55);
        armL.rotation.set(-1.45 - side * 0.4, 0, 0.55);
        legR.rotation.x = step;
        legL.rotation.x = -step;
        return;
      }
      const up = ease(since, RISES, STANDS), run = ease(since, RUNS, EDGE), leap = Math.min(1, Math.max(0, (since - EDGE + 0.1) / (SPLASH - EDGE + 0.1)));
      const hail = ease(since, HAILS, HAILS + 0.5) * (1 - ease(since, DRESSES - 0.7, DRESSES - 0.2)), dress = ease(since, DRESSES, CAPPED - 0.1) * (1 - ease(since, CAPPED + 0.3, RUNS - 0.2)), going = ease(since, RUNS, RUNS + 0.4) * (1 - leap);
      const stride = Math.sin(since * 11) * 0.8 * going, high = ease(since, EDGE - 0.2, EDGE + 0.15);
      // Виростає з калюжі тонким і довгим, а тоді осідає у свій розмір.
      const stretch = Math.sin(up * Math.PI) * 0.22;
      root.scale.set(1.12 * (0.55 + 0.45 * up), 1.12 * (1 + stretch), 1.12 * (0.55 + 0.45 * up));
      root.position.set(0, -2.45 * (1 - up) + Math.abs(stride) * 0.06 + Math.sin(leap * Math.PI) * 0.55 - leap * 1.5, STAND + (rim - 0.25 - STAND) * run + (dive - rim + 0.25) * leap);
      root.rotation.set(leap * 1.9, 0, Math.sin(since * 2.2) * 0.05 * hail);
      armR.rotation.set(-2.75 * Math.max(dress, high) - stride * 0.7, 0, dress * 0.35);
      armL.rotation.set(-2.75 * Math.max(dress, high, hail) + stride * 0.7, 0, dress * -0.35 + Math.sin(time * 7) * 0.3 * hail);
      legR.rotation.x = stride;
      legL.rotation.x = -stride;
      if (dry === 0) return;
      // Глянуло вниз — води нема. Розвело руками. Сіло, гойдає ногами.
      const looks = ease(dry, 0.1, 0.7) * (1 - ease(dry, 1.7, 2.2)), shrug = ease(dry, 2.1, 2.5) * (1 - ease(dry, 3.3, 3.7)), sits = ease(dry, 3.8, 4.8);
      root.position.set(0, -0.86 * 1.12 * sits + 0.02, rim - 0.30 + sits * 0.12);
      root.rotation.set(looks * 0.42 - sits * 0.04, 0, Math.sin(dry * 1.3) * 0.04 * sits);
      armR.rotation.set(-looks * 0.3 - shrug * 0.7 - sits * 0.72, 0, -shrug * 0.75 + sits * 0.12);
      armL.rotation.set(-looks * 0.3 - shrug * 0.7 - sits * 0.72, 0, shrug * 0.75 - sits * 0.12);
      legR.rotation.x = -sits * (1.05 + Math.sin(dry * 2.4) * 0.16);
      legL.rotation.x = -sits * (1.05 - Math.sin(dry * 2.4) * 0.16);
    },
  };
}
