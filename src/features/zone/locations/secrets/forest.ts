// Рудий ліс: оселя в пні на болоті, осел коло неї й двоє, що ніяк не поділять галявину.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { between, createRng } from '../../core/rng';
import { plate } from '../papers';
import { paper, type Stage } from '../stage';
import { ease, Model, part, person, shadow, stand, type Egg, type Sculpted } from './model';

const MOSS = [0x4a5c2c, 0x586a30, 0x3e4f28] as const;
const LEGS = ['fr', 'fl', 'br', 'bl'] as const;

/** Дім у велетенському пні. За шибкою хтось є, і йому дуже добре самому. */
export function swampHut(stage: Stage, pack: Sculpted, bark: THREE.Texture, wood: THREE.Texture, at: Spot, yaw: number): Egg {
  const rng = createRng(61);
  const group = stand(stage, at, yaw);
  const put = (name: string, map: THREE.Texture, paint: readonly [number, number, number] = [1, 1, 1], parent: THREE.Object3D = group) => stage.dressed(pack.geometry(name), { epoch: 'then', map, flat: true, double: true, paint }, parent);
  put('hut/bark', bark, [2.2, 1.95, 1.6]);
  put('hut/pipe', bark, [2.2, 1.95, 1.6]);
  put('hut/wood', wood, [2, 1.75, 1.45]);
  put('hut/roof', stage.grain);
  for (const name of ['hut/moon', 'hut/pane']) put(name, stage.white);
  const someone = new THREE.Group(), eyes = new THREE.Group();
  group.add(someone);
  // Повіки сходяться на висоті самих очей.
  const LEVEL = 1.385;
  eyes.position.y = LEVEL;
  someone.add(eyes);
  put('hut/shade', stage.white, [1, 1, 1], someone);
  const gaze = pack.geometry('hut/eyes').translate(0, -LEVEL, 0);
  stage.dressed(gaze, { epoch: 'then', map: stage.white, flat: true }, eyes);

  // Калюжа перед ґанком, рогіз, латаття й мухомори.
  const rest = new Model()
    .put(new THREE.CircleGeometry(1, 30), 0x1f2b1c, { at: [0.5, 0.022, 3.5], turn: [-Math.PI / 2, 0, 0], scale: [2.6, 1.25, 1] })
    .put(new THREE.CircleGeometry(1, 26), 0x33402a, { at: [0.8, 0.026, 3.45], turn: [-Math.PI / 2, 0, 0], scale: [1.5, 0.6, 1] });
  for (let i = 0; i < 26; i += 1) {
    const turn = between(rng, -0.7, 3.9), x = 0.5 + Math.cos(turn) * 2.6 * between(rng, 0.9, 1.08), z = 3.5 + Math.sin(turn) * 1.3 * between(rng, 0.9, 1.1), tall = between(rng, 0.6, 1.25);
    if (z > 4.1 && Math.abs(x) < 1.6) continue;
    rest.rod(0x64783a, 0.01, 0.02, tall, { at: [x, tall / 2, z], turn: [between(rng, -0.1, 0.1), 0, between(rng, -0.1, 0.1)] }, 5);
    if (i % 2) rest.rod(0x5a3a22, 0.034, 0.034, 0.19, { at: [x, tall, z] }, 7);
  }
  for (let i = 0; i < 8; i += 1) rest.put(new THREE.CircleGeometry(between(rng, 0.12, 0.24), 12, 0.4, 5.6), MOSS[i % 3]!, { at: [between(rng, -1.4, 2.6), 0.032, between(rng, 3, 4.1)], turn: [-Math.PI / 2, 0, between(rng, 0, 6)] });
  for (const [x, z, size] of [[-1.75, 2.7, 1], [-1.55, 2.95, 0.7], [2.55, 2.3, 0.85]] as const) {
    rest.rod(0xeee5cf, 0.045 * size, 0.06 * size, 0.24 * size, { at: [x, 0.12 * size, z] }).put(new THREE.SphereGeometry(0.17 * size, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xb5321f, { at: [x, 0.2 * size, z], scale: [1, 0.8, 1] });
    for (let i = 0; i < 6; i += 1) rest.ball(0xf6efdd, 0.02 * size, { at: [x + Math.cos(i * 1.05) * 0.11 * size, 0.29 * size, z + Math.sin(i * 1.05) * 0.11 * size] });
  }
  stage.dressed(rest.build(false), { epoch: 'then', map: stage.white, flat: true, double: true }, group);
  const sign = plate('НЕ ТУРБУВАТИ. ЗОВСІМ', '#a57f52', '#2b1a0d', 1024, 230);
  stage.textures.push(sign);
  stage.dressed(new Model().rod(0xa08562, 0.045, 0.055, 1.3, { at: [-1.74, 0.65, 4], turn: [0, 0, 0.07] }, 8).build(), { epoch: 'then', map: bark, flat: true, paint: [2, 1.8, 1.5] }, group);
  stage.dressed(paper(1.2, 0.27, { x: -1.78, y: 1.2, z: 4.07 }, [0, 0, 0.07]), { epoch: 'then', map: sign, flat: true, double: true }, group);
  shadow(stage, group, 7.4, 6.6);

  // Осел пасеться поруч: у цій історії він теж є.
  const donkey = new THREE.Group();
  donkey.position.set(1.25, 0, 5);
  donkey.rotation.y = -1.35;
  group.add(donkey);
  part(stage, pack, 'donkey/body', donkey);
  const neck = part(stage, pack, 'donkey/neck', donkey), tail = part(stage, pack, 'donkey/tail', donkey);
  for (const leg of LEGS) part(stage, pack, `donkey/${leg}`, donkey);
  shadow(stage, donkey, 1.2, 1.9);

  return {
    id: 'lis-hut',
    update({ time }, since) {
      const noticed = ease(since, 0.2, 0.7);
      // Кліпає раз на кілька секунд, зиркає на боки. Помітили — пірнув під вікно, а тоді знову виглядає.
      const blink = time % 4.3 < 0.13 || time % 7.1 < 0.12 ? 0.08 : 1, peek = ease(since, 5, 7.5);
      eyes.scale.y = blink;
      eyes.position.x = Math.sin(time * 0.5) * 0.02;
      someone.position.set(Math.sin(time * 0.23) * 0.04, -0.62 * noticed + 0.36 * peek, 0);
      // Осел скубе траву; на фотоапарат підводить голову й жує далі.
      const up = Math.max(noticed * (1 - ease(since, 9, 11)), ease(Math.sin(time * 0.21), 0.93, 0.99));
      neck.rotation.set(1.28 * (1 - up) + Math.sin(time * 5.2) * 0.022, 0.5 * up, 0);
      tail.rotation.set(0.1, 0, Math.sin(time * 1.9) * 0.28);
    },
  };
}

/** Вовк і блідий. Доки їх не зняли, наскакують одне на одного; зняли — один виє, другий сяє. */
export function duel(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  const group = stand(stage, at, yaw);
  const wolf = new THREE.Group();
  group.add(wolf);
  part(stage, pack, 'wolf/body', wolf);
  const neck = part(stage, pack, 'wolf/neck', wolf), tail = part(stage, pack, 'wolf/tail', wolf);
  const [fr, fl, br, bl] = LEGS.map((leg) => part(stage, pack, `wolf/${leg}`, wolf));
  shadow(stage, wolf, 1.3, 2.6);
  const pale = person(stage, pack, 'pale', group, [1.35, 0, -Math.PI / 2, 1.02]);
  const sparks = [0, 1, 2].map((i) => {
    const spark = new THREE.Group();
    pale.root.add(spark);
    stage.dressed(pack.geometry(`pale/spark-${i}`), { epoch: 'then', map: stage.white, flat: true, double: true }, spark);
    return spark;
  });
  return {
    id: 'lis-duel',
    update({ time }, since) {
      const peace = ease(since, 0, 1.1), war = 1 - peace;
      // Вовк присідає, стрибає, відступає; блідий щоразу вислизає вбік.
      const beat = (time * 0.42) % 1, crouch = (ease(beat, 0.1, 0.32) - ease(beat, 0.34, 0.42)) * war, leap = (ease(beat, 0.34, 0.5) - ease(beat, 0.56, 0.95)) * war;
      wolf.position.set(-1.0 + leap * 0.85 - crouch * 0.18 - peace * 0.1, leap * 0.34 - crouch * 0.1, 0);
      wolf.rotation.set(0, Math.PI / 2 - 0.5 - peace * 0.55, 0);
      wolf.rotation.x = -leap * 0.22 + crouch * 0.06;
      // Мир: голова до неба, пісня; далі дивиться в об'єктив.
      const howl = ease(since, 1, 1.9) - ease(since, 5.4, 6.4);
      neck.rotation.set(-howl * 0.95 + crouch * 0.24 - leap * 0.1 + Math.sin(time * 9) * 0.012 * war, 0.42 * peace * (1 - howl), 0);
      tail.rotation.set(-0.15 + leap * 0.5, 0, Math.sin(time * (2 + peace * 5)) * (0.12 + 0.25 * peace));
      for (const leg of [fr!, fl!]) leg.rotation.x = -leap * 0.95 + crouch * 0.25;
      for (const leg of [br!, bl!]) leg.rotation.x = leap * 0.6 - crouch * 0.12;
      const dodge = leap;
      pale.root.position.set(1.15 + dodge * 0.55, dodge * 0.1, -dodge * 0.55);
      pale.root.rotation.set(0, -Math.PI / 2 + 0.45 + peace * 0.95, dodge * 0.16);
      pale.armR.rotation.set(-0.35 * war - dodge * 0.5, 0, 0);
      pale.armL.rotation.set(-0.25 * war - dodge * 0.7, 0, 0);
      pale.legR.rotation.x = -0.28 * war + dodge * 0.4;
      pale.legL.rotation.x = 0.24 * war - dodge * 0.3;
      pale.root.position.y -= 0.03 * war;
      // На сонці він іскрить. Чим мажеться, не каже.
      sparks.forEach((spark, i) => { spark.visible = peace > 0.9 && Math.sin(time * 5.5 + i * 2.1) > -0.2; });
    },
  };
}
