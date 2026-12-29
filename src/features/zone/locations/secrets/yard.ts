// Двір біля ківша: молот, по який прилітають, і машина, яка чекає на пасажирок.
import * as THREE from 'three';
import type { Spot } from '../../core/look';
import { between, createRng } from '../../core/rng';
import { plate } from '../papers';
import { paper, type Stage } from '../stage';
import { ease, Model, part, person, shadow, stand, type Egg, type Sculpted } from './model';

/** Зубчаста блискавка від хмар до точки (0, 0, 0): дві перехресні стрічки. */
function bolt(seed: number): THREE.BufferGeometry {
  const rng = createRng(seed), model = new Model();
  const strand = (from: THREE.Vector3, to: THREE.Vector3, steps: number, thick: number) => {
    let last = from;
    for (let i = 1; i <= steps; i += 1) {
      const next = from.clone().lerp(to, i / steps), loose = i < steps ? 0.42 : 0;
      next.x += between(rng, -loose, loose);
      next.z += between(rng, -loose, loose);
      const way = next.clone().sub(last), long = way.length();
      const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()), 'YXZ');
      const middle = last.clone().add(next).multiplyScalar(0.5);
      model.rod(0xdff0ff, thick, thick, long * 1.04, { at: [middle.x, middle.y, middle.z], turn: [turn.x, turn.y, turn.z], glow: 1 }, 4);
      if (steps > 9 && i % 7 === 4) strand(next.clone(), next.clone().add(new THREE.Vector3(between(rng, -3, 3), -between(rng, 2, 4), between(rng, -2, 2))), 8, thick * 0.45);
      last = next;
    }
  };
  strand(new THREE.Vector3(between(rng, -3, 3), 24, -3), new THREE.Vector3(0, 0, 0), 36, 0.042);
  return model.build(false);
}

/** Коли б'є і скільки світиться: три окремі спалахи, без миготіння. */
const STRIKES = [1.7, 3, 7.6] as const, FLASH = 0.34;
/** Прилетів, узяв, підняв, відлетів — секунди від знімка. */
const COMES = 3.1, LANDS = 5, CALLS = 5.4, TAKES = 6.1, RAISES = 7.4, LEAVES = 9.2, GONE = 12.5;

/** Молот на камені. Зняли — здійнявся, у нього вдарило, і по нього прилетіли. */
export function hammer(stage: Stage, pack: Sculpted, concrete: THREE.Texture, at: Spot, yaw: number): Egg {
  const group = stand(stage, at, yaw);
  stage.dressed(pack.geometry('rock'), { epoch: 'then', map: concrete, flat: true, paint: [0.9, 0.88, 0.84] }, group);
  const words = plate('Підніме лише гідна', '#e0a63a', '#2b2118', 900, 150), thanks = plate('Забрав. Дякую. Т.', '#f3ecd8', '#2c241c', 900, 170);
  stage.textures.push(words, thanks);
  stage.dressed(new Model().rod(0x7a6046, 0.03, 0.035, 0.6, { at: [-0.95, 0.3, 0.85], turn: [0, 0, 0.05] }, 8).build(), { epoch: 'then', map: stage.white, flat: true }, group);
  stage.dressed(paper(0.92, 0.153, { x: -0.96, y: 0.6, z: 0.89 }, [-0.12, 0, 0.05]), { epoch: 'then', map: words, flat: true, double: true }, group);
  const note = new THREE.Group();
  group.add(note);
  stage.dressed(paper(0.66, 0.125, { x: 0.02, y: 0.485, z: 0.2 }, [-1.15, 0, -0.08]), { epoch: 'then', map: thanks, flat: true, double: true }, note);
  shadow(stage, group, 2.6, 2.3);

  const lifted = part(stage, pack, 'hammer', group);
  const bolts = [71, 93].map((seed) => {
    const flash = new THREE.Group();
    group.add(flash);
    stage.dressed(bolt(seed), { epoch: 'then', map: stage.white, flat: true }, flash);
    return flash;
  });
  const guest = person(stage, pack, 'thunder', group, [0, 0, 0, 1.08]), cape = part(stage, pack, 'thunder/cape', guest.root);
  // Де в кулаці лежить руків'я: голова молота висить униз, а коли рука вгорі — дивиться в небо.
  const grip = new THREE.Object3D();
  grip.position.set(-0.17, -0.5, 0.26).sub(new THREE.Vector3(0, 0.34, 0));
  guest.armR.add(grip);
  const REST = new THREE.Vector3(0, 0.575, 0), HIGH = new THREE.Vector3(0, 2.15, 0);
  const held = new THREE.Vector3(), palm = new THREE.Vector3(), turned = new THREE.Quaternion(), own = new THREE.Quaternion(), level = new THREE.Quaternion();
  let struck = 0;
  return {
    id: 'kiv-hammer',
    update({ time }, since, thunder) {
      const done = since > GONE;
      note.visible = since > TAKES;
      lifted.visible = !done;
      guest.root.visible = since > COMES && !done;
      bolts.forEach((flash) => { flash.visible = false; });
      if (since < 0) {
        // Доти лише здригається, ніби вагається.
        lifted.position.copy(REST);
        lifted.rotation.set(0, 0.5, Math.sin(time * 40) * Math.max(0, Math.sin(time * 0.9) - 0.93) * 0.3);
        return;
      }
      if (done) return;
      const up = ease(since, 0.2, 1.6), shiver = Math.sin(time * 34) * 0.012 * up;
      held.copy(REST).lerp(HIGH, up);
      own.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, 0.5 + Math.max(0, since - 0.4) * 1.3);

      // Гість: з-за сосен — униз, постояв, — і назад у небо.
      const came = ease(since, COMES, LANDS), left = Math.max(0, since - LEAVES) ** 2;
      const high = (1 - came) * 13 + left * 3.4, { root, armR, armL, legR, legL } = guest;
      root.position.set(0.75 - (1 - came) * 4 + left * 0.8, 0.42 + high + Math.sin(time * 1.8) * 0.05, -1.35 - (1 - came) * 7 - left * 0.9);
      const flying = Math.max(1 - came, ease(since, LEAVES, LEAVES + 0.7));
      root.rotation.set(flying * 0.45, -0.1, 0);
      const call = ease(since, CALLS - 0.5, CALLS), aloft = ease(since, RAISES - 0.7, RAISES);
      armR.rotation.set(-1.0 * call * (1 - aloft) - 2.75 * aloft, 0, -0.1 * aloft);
      armL.rotation.set(-0.15 - flying * 0.4, 0, 0.12);
      legR.rotation.x = 0.1 + flying * 0.35;
      legL.rotation.x = -0.14 + flying * 0.2;
      cape.rotation.set(0.22 + flying * 0.75 + Math.sin(time * 5) * 0.06, 0, Math.sin(time * 3.1) * 0.05);

      // Летить у долоню й далі живе в ній.
      const taken = ease(since, CALLS, TAKES);
      if (taken > 0) {
        group.updateWorldMatrix(true, false);
        grip.updateWorldMatrix(true, false);
        grip.getWorldPosition(palm);
        group.worldToLocal(palm);
        held.lerp(palm, taken);
        grip.getWorldQuaternion(turned);
        group.getWorldQuaternion(level).invert();
        own.slerp(turned.premultiply(level), taken);
      }
      lifted.position.copy(held);
      lifted.position.x += shiver * (1 - taken);
      lifted.quaternion.copy(own);

      STRIKES.forEach((when, i) => {
        const age = since - when;
        if (age < 0) return;
        if (struck <= i) {
          struck = i + 1;
          thunder();
        }
        if (age > FLASH) return;
        const flash = bolts[i % 2]!, thin = 1 - (age / FLASH) ** 2;
        flash.visible = true;
        flash.position.copy(lifted.position);
        flash.scale.set(thin, 1, thin);
      });
    },
  };
}

/** Дорога з двору, метри від авто в осях місця: поміж деревами обох часів (найвужче місце — два метри до стовбура). */
const ROAD = [[-10.2, -6.3], [-11.6, -4], [-12.3, -1.2], [-12.5, 1.4], [-12.6, 4], [-13.2, 6.4], [-14.9, 8.8], [-17.2, 11.1], [-19.6, 13.2], [-22, 15.5]] as const;
const HOPS = 4.6, STARTS = 6.6, ARRIVES = 16;

/** Відкрите авто й дві з пакетами. Зняли — сіли й поїхали. */
export function testDrive(stage: Stage, pack: Sculpted, at: Spot, yaw: number): Egg {
  const group = stand(stage, at, yaw);
  const car = new THREE.Group();
  group.add(car);
  part(stage, pack, 'car/body', car);
  part(stage, pack, 'car/bow', car).position.set(1.15, 0.985, 0);
  const wheels = [[1.22, 0.66], [1.22, -0.66], [-1.18, 0.66], [-1.18, -0.66]].map(([x, z]) => {
    const wheel = part(stage, pack, 'car/wheel', car);
    wheel.position.set(x!, 0.325, z!);
    return wheel;
  });
  shadow(stage, car, 5, 2.4);

  const props = new Model();
  for (const [x, z] of [[-2.9, 1.9], [0.9, 2.1], [2.7, 1.7]] as const) props.box(0xd9632c, [0.34, 0.04, 0.34], { at: [x, 0.02, z] }).cone(0xe8702f, 0.13, 0.5, { at: [x, 0.28, z] }, 14).rod(0xf6f0e2, 0.075, 0.095, 0.1, { at: [x, 0.3, z] }, 14);
  for (const x of [1.45, 2.55]) props.rod(0x7a6046, 0.035, 0.035, 1.9, { at: [x, 0.95, -1.5] }, 8);
  stage.dressed(props.build(), { epoch: 'then', map: stage.white, flat: true }, group);
  const sign = plate('ТЕСТ-ДРАЙВ', '#f1e6cc', '#c8453a', 900, 260), deal = plate('Підвезеш — купон на одяг', '#c8453a', '#fff3d8', 1024, 150);
  stage.textures.push(sign, deal);
  stage.dressed(paper(1.5, 0.43, { x: 2, y: 1.72, z: -1.45 }, [0, 0, 0.02]), { epoch: 'then', map: sign, flat: true, double: true }, group);
  stage.dressed(paper(1.5, 0.22, { x: 2, y: 1.36, z: -1.45 }, [0, 0, 0.02]), { epoch: 'then', map: deal, flat: true, double: true }, group);

  // Перша стоїть ближче до нас і сяде поруч, друга обійде авто й візьме кермо.
  const riders = ([
    { name: 'rose', walk: [[-1.55, 1.75], [-1, 1.4], [-0.34, 1.12]], seat: 0.275, wave: 'armR', bags: 'armL' },
    { name: 'mint', walk: [[-0.75, 1.95], [-2.1, 1.75], [-2.75, 0.2], [-1.8, -1.2], [-0.34, -1.12]], seat: -0.275, wave: 'armL', bags: 'armR' },
  ] as const).map(({ name, walk, seat, wave, bags }, i) => {
    const body = person(stage, pack, name, car, [walk[0][0], walk[0][1], 0.4, 0.95]);
    stage.dressed(pack.geometry(`${name}/bags`), { epoch: 'then', map: stage.grain, flat: true }, body[bags]);
    return { body, seat, wave: body[wave], bags: body[bags], i, path: new THREE.CatmullRomCurve3(walk.map(([x, z]) => new THREE.Vector3(x, 0, z))) };
  });

  // Осі місця: щоб авто їхало дорогою плану, а не навмання.
  const road = new THREE.CatmullRomCurve3(ROAD.map(([x, z]) => new THREE.Vector3(x - at.x, 0, z - at.z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw)));
  const length = road.getLength(), spot = new THREE.Vector3(), way = new THREE.Vector3();
  return {
    id: 'kiv-car',
    update({ time }, since) {
      car.visible = since < ARRIVES;
      if (!car.visible) return;
      for (const { body: { root, legR, legL }, seat, wave, bags, path, i } of riders) {
        const t = since - i * 0.35, walked = since < 0 ? 0 : ease(t, 0.4, HOPS - 0.35), hop = ease(t, HOPS - 0.35, HOPS + 0.75);
        path.getPointAt(walked, spot);
        path.getTangentAt(Math.min(0.999, walked), way);
        const going = ease(t, 0.4, 0.8), stride = Math.sin(walked * path.getLength() * 4.6) * 0.5 * going * (1 - hop) * (walked < 1 ? 1 : 0);
        root.position.set(
          THREE.MathUtils.lerp(spot.x, -0.36, hop),
          Math.abs(stride) * 0.04 + hop * -0.09 + Math.sin(hop * Math.PI) * 0.62,
          THREE.MathUtils.lerp(spot.z, seat, hop),
        );
        const heading = Math.atan2(way.x, way.z);
        root.rotation.set(0, THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.25 + i * 0.2, heading, going), Math.PI / 2, hop), 0);
        legR.rotation.x = stride - 1.5 * hop;
        legL.rotation.x = -stride - 1.5 * hop;
        // Поки стоять — ловлять попутку; у дорозі махають тій, хто знімає.
        const hail = 1 - going, joy = ease(since, STARTS - 0.6, STARTS);
        wave.rotation.set(Math.sin(time * 5 + i * 2) * 0.16 * Math.max(hail, joy) - 0.55 * joy, 0, Math.sin(time * 5 + i) * 0.14 * Math.max(hail, joy));
        bags.rotation.x = -stride * 0.4 - 0.75 * hop;
      }
      // Мотор уже працює; сіли — рушили, і дедалі швидше.
      const drive = Math.min(1, Math.max(0, (since - STARTS) / (ARRIVES - STARTS))), along = drive ** 1.7;
      road.getPointAt(along, car.position);
      road.getTangentAt(Math.min(0.999, along), way);
      const steer = ease(since, STARTS, STARTS + 1.6);
      car.rotation.set(0, Math.atan2(-way.z, way.x) * steer, 0);
      car.position.y = Math.sin(time * 31) * 0.004;
      for (const wheel of wheels) wheel.rotation.z = (-along * length) / 0.325;
    },
  };
}
