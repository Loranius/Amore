// ============================================================
// PortalStage — усе, що всередині <Canvas>, крім самого артефакта.
// ------------------------------------------------------------
// Камера, орбіта, світло й оточення мусять читати один кадр
// (portalCameraFrame), інакше подіум опиниться в іншому місці, ніж на
// нього розраховує камера. Тримати їх у різних компонентах означало б
// передавати аспект трьома шляхами — тож вони живуть разом.
// ============================================================
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { heroPainted, registerHeroCapture } from '@/features/world/heroCrossing';
import { reportChronicleCamera } from '@/features/chronicle/chronicleStore';
import { OrbitControls } from '@react-three/drei';
import {
  PORTAL_ORBIT_DAMPING,
  PORTAL_ZOOM_SPEED,
  coarsePointerNow,
  portalOrbitRotateSpeed,
} from './portalOrbit';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { PortalCameraRig, PortalEnvironment } from './PortalEnvironment';
import { usePortalHandGesture } from './usePortalHandGesture';
import { PortalSky } from './PortalSky';
import { CRYSTAL_CENTRE_POSE, type WorldCameraPose } from '@/features/world/crystalAtlas';
import type { WorldMotionMode } from '@/features/world/sceneDirector';
import {
  PORTAL_KEY_LIGHT,
  PORTAL_PALETTES,
  PORTAL_RIM_LIGHT,
  portalCameraFrame,
  portalTargetShareAt,
} from './portalScene';
import { portalPoseUnderHeader, type PortalHeadroom } from './portalHeadroom';

/**
 * Огляд для «Історії росту» (ADR-0299). `point` — частина об'єкта в
 * координатах сцени, до висоти якої веде камера; без неї вона лише стає на
 * `azimuth` і трохи наближається.
 */
export interface PortalInspect {
  azimuth: number;
  point: readonly [number, number, number] | null;
  /** Частка звичайної відстані: 0.9 — легкий зум, 0.6 — один рік. */
  zoom: number;
}

/** Яку частку шляху до середини екрана проходить обраний рік. */
const INSPECT_CENTRE = 0.7;

/** Наскільки піднімається зображення, щоб об'єкт стояв над шторкою хроніки. */
const INSPECT_LIFT = 0.2;
/** На широкому екрані шторка стоїть збоку: об'єкт піднімати нема від чого. */
const INSPECT_LIFT_WIDE = 0.03;

/**
 * Зсув зображення вгору (`setViewOffset`) і звіт про азимут камери.
 *
 * Зсув — не рух камери: ракурс лишається тим, що обрав режисер, лише кадр
 * з'їжджає вгору, як сторінка. Плавний, з тим самим згасанням, що й
 * поворот, щоб шторка й об'єкт рухались разом.
 */
function InspectView({ lift, point, target, reduceMotion }: { lift: number; point: PortalInspect['point']; target: readonly number[]; reduceMotion: boolean }) {
  const current = useRef(0);
  const aside = useRef(0);
  const at = useRef(new THREE.Vector3());
  useFrame(({ camera, size }, delta) => {
    reportChronicleCamera(Math.atan2(camera.position.x - target[0]!, camera.position.z - target[2]!));
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const k = reduceMotion ? 1 : 1 - Math.exp(-delta / 0.18);
    current.current += (lift - current.current) * k;
    // Гілка року збоку від осі: кадр зсувається до неї, а ракурс лишається.
    let wanted = 0;
    if (point) {
      if (camera.view?.enabled) camera.clearViewOffset();
      camera.updateMatrixWorld();
      wanted = (at.current.set(point[0], point[1], point[2]).project(camera).x / 2) * INSPECT_CENTRE;
    }
    aside.current += (wanted - aside.current) * k;
    if (current.current < 1e-3 && lift === 0) {
      aside.current = 0;
      if (camera.view?.enabled) camera.clearViewOffset();
      current.current = 0;
      return;
    }
    camera.setViewOffset(size.width, size.height, size.width * aside.current, size.height * current.current, size.width, size.height);
  });
  return null;
}

/** Стільки кадрів сцена малює, перш ніж туман над нею розійдеться. */
const FIRST_FRAMES = 3;
/** Довше шейдерів не чекаємо: краще один важкий кадр, ніж жодного. */
const LONGEST_COMPILE_MS = 4000;

/** Поки змонтований, полотно кадрів не малює: пріоритет > 0 забирає це собі. */
function HoldFrames() {
  useFrame(() => {}, 1);
  return null;
}

/**
 * Зв'язок полотна з переходом між героями (ADR-0299): каже, що герой уже
 * намальований, і віддає свій останній кадр, коли його змінюють.
 *
 * Шейдери збираються ДО першого кадру й осторонь (ADR-0300). Перший кадр із
 * незібраними шейдерами тримає графічний процесор, і разом зі сценою стає все
 * на екрані — саме тоді туман «застигав».
 */
function HeroCrossingLink() {
  const { gl, scene, camera, invalidate } = useThree();
  const frames = useRef(0);
  const [compiled, setCompiled] = useState(false);
  useEffect(() => registerHeroCapture((into) => {
    const from = gl.domElement;
    // Під туманом повна різкість ні до чого.
    into.width = Math.max(1, Math.round(from.clientWidth));
    into.height = Math.max(1, Math.round(from.clientHeight));
    // Буфер полотна живий лише в тій самій задачі, що й кадр.
    gl.render(scene, camera);
    into.getContext('2d')?.drawImage(from, 0, 0, into.width, into.height);
  }), [gl, scene, camera]);
  useEffect(() => {
    // Непрозоре полотно без жодного кадру — чорне.
    gl.domElement.style.visibility = 'hidden';
    let alive = true;
    const go = () => {
      if (!alive) return;
      alive = false;
      setCompiled(true);
      invalidate();
    };
    const timer = setTimeout(go, LONGEST_COMPILE_MS);
    gl.compileAsync(scene, camera).then(go, (error: unknown) => {
      console.error('[PortalStage] шейдери не зібрались заздалегідь:', error);
      go();
    });
    return () => { alive = false; clearTimeout(timer); };
  }, [gl, scene, camera, invalidate]);
  useFrame(() => {
    if (!compiled || frames.current > FIRST_FRAMES) return;
    frames.current += 1;
    if (frames.current === 2) gl.domElement.style.visibility = '';
    if (frames.current > FIRST_FRAMES) heroPainted();
    // На березі полотно малює лише на прохання.
    else invalidate();
  });
  return compiled ? null : <HoldFrames />;
}

export interface PortalStageProps {
  seed: number;
  theme: 'light' | 'dark';
  quality: 'high' | 'balanced' | 'low' | 'fallback';
  reduceMotion: boolean;
  /**
   * Радіус видимих кристалів.
   *
   * Подіум під нього більше не масштабується: руїна — це місце сталого
   * розміру, і підганятись тепер мусить кристал (`PortalRuin`). Проп
   * лишається, бо саме він понесе цю підгонку, коли кристал перепишуть;
   * доти сцена його не читає, і це названо, а не сховано.
   */
  artifactSceneRadius?: number | undefined;
  /** Радіус самих кристалів — кадр камери будується під нього. */
  crystalsSceneRadius: number;
  /**
   * Наскільки високо стоїть артефакт у сцені.
   *
   * Кадр камери йде за ним: малий кристал знімається зблизька як головний
   * артефакт екрана, великий — здалеку, з залою за ним. Див.
   * `portalCameraFrame`.
   */
  artifactSceneHeight: number;
  /** Напрямки гілок кварцової жили — камінь платформи вигинається над ними. */
  veinBearings: readonly number[];
  /** Виліт жили в одиницях сцени — усередині нього камінь лишається пласким. */
  veinReach: number;
  /**
   * Куди дивиться світ на поточному маршруті (атлас, ADR-0021).
   *
   * Приходить пропом, а не з `useWorldPose()` тут, і це не стиль. `<Canvas>`
   * тримає власний корінь React; зміна контексту ззовні не перемальовує його
   * сама по собі. Виміряно на живому порталі: коли позу читали всередині
   * полотна, зміна маршруту доїжджала до камери **через 30 секунд** — рівно
   * тоді, коли щось інше змушувало перемалюватись батька. Проп проходить
   * через дітей `<Canvas>`, і це працює завжди.
   */
  pose?: WorldCameraPose | undefined;
  /** Власне обертання кристала у фоні модуля, рад/с. */
  spin?: number | undefined;
  /** Режим руху світу (§27). Реф — його читає цикл рендера, не DOM. */
  motionMode?: { current: Exclude<WorldMotionMode, 'navigation'> } | undefined;
  /**
   * Чи можна крутити сцену пальцем.
   *
   * Тільки на головній. У модулі камера приходить у позу маршруту й лишається
   * там: власник сформулював це прямо — «зробити покрут і стати сталим». Поки
   * орбіту дозволяли всюди, дошка бажань будувалась під один азимут, а глядач
   * від'їжджав на інший, і половину бажань доводилось дошукувати обертом.
   */
  allowOrbit?: boolean | undefined;
  /**
   * Режим огляду з конструктора: відпускає режисер камери та додає zoom/pan.
   * Після вимкнення PortalCameraRig повертає канонічний кадр сцени.
   */
  freeCamera?: boolean | undefined;
  /**
   * Малювати небо В СЦЕНІ, а не лишати його CSS-градієнту під полотном.
   *
   * Вмикається разом із заломленням (`?gfx=refraction`) і тільки з ним:
   * буфер `renderTransmissionPass` містить лише об'єкти сцени, тож без
   * цього прозоре тіло показує білий прямокутник (ADR-0178).
   */
  sky?: boolean | undefined;
  /**
   * Чий світ довкола. `island` — летючий острів кристала; `none` — лише
   * камера, жести й світло, а світ малює сам вид (дерево v2, ADR-0218:
   * «дерево — луг», PRODUCT.md, а не острів кристала).
   */
  world?: 'island' | 'none' | undefined;
  /** Огляд «Історії росту» (ADR-0299); `null` — звичайна камера маршруту. */
  inspect?: PortalInspect | null | undefined;
  /**
   * Верх і низ намальованого, коли маршрут — головна з шапкою над сценою:
   * поза опускає його під назву світу (ADR-0271). `null` — шапки немає.
   */
  headroom?: PortalHeadroom | null | undefined;
  children: ReactNode;
}

export function PortalStage({
  seed,
  theme,
  quality,
  reduceMotion,
  crystalsSceneRadius,
  artifactSceneHeight,
  veinBearings,
  veinReach,
  pose: routePose,
  spin,
  motionMode,
  allowOrbit = true,
  freeCamera = false,
  sky = false,
  world = 'island',
  inspect = null,
  headroom = null,
  children,
}: PortalStageProps) {
  const size = useThree((state) => state.size);
  const controls = useRef<OrbitControlsImpl>(null);
  // Питається РАЗ: миша не з'являється на телефоні посеред жесту.
  const [coarsePointer] = useState(coarsePointerNow);
  const aspect = size.height > 0 ? size.width / size.height : 1;
  const frame = useMemo(
    () => portalCameraFrame(aspect, crystalsSceneRadius, artifactSceneHeight),
    [aspect, crystalsSceneRadius, artifactSceneHeight],
  );
  const pose = useMemo(
    () => (headroom
      ? portalPoseUnderHeader(frame, routePose ?? CRYSTAL_CENTRE_POSE, headroom, { width: size.width, height: size.height })
      : routePose),
    [frame, routePose, headroom, size.width, size.height],
  );
  const palette = PORTAL_PALETTES[theme];
  /*
   * «Історія росту» — лише ще одна поза для режисера. Перехід до
   * неї, розчинення ручного повороту й повернення назад робить він сам, тим
   * самим згасанням, що й між маршрутами: окремої анімації тут немає.
   */
  const shownPose = useMemo<WorldCameraPose | undefined>(() => {
    if (!inspect) return pose;
    const base = pose ?? CRYSTAL_CENTRE_POSE;
    if (!inspect.point) return { ...base, azimuth: inspect.azimuth, distance: base.distance * inspect.zoom };
    const y = inspect.point[1];
    return {
      ...base,
      azimuth: inspect.azimuth,
      targetHeight: portalTargetShareAt(frame, y),
      distance: base.distance * inspect.zoom,
    };
  }, [inspect, pose, frame]);
  /*
   * У КЕРОВАНІЙ КАМЕРІ РУКА — НАША, А НЕ `OrbitControls` (ADR-0211, ADR-0298).
   * Той рухав камеру подіями й гасив на кадр, і на телефоні це давало
   * ривки; а щипок рахував пальці окремо від повороту, і герой застигав.
   * Межі відстані тримає директор (`clampZoom`), один на всіх.
   * `OrbitControls` лишився вільній камері конструктора, де директор
   * камеру не тримає, — зі своїми межами (0.16…3.2), щоб підійти впритул
   * до грані.
   */
  const hand = usePortalHandGesture(
    allowOrbit && !freeCamera,
    portalOrbitRotateSpeed(coarsePointer, false),
    reduceMotion,
  );

  return (
    <>
      {sky && <PortalSky theme={theme} />}
      {/* Одне домінантне джерело, решта — натяк.
          Було два майже рівні зустрічні прожектори (1.08 і 0.82) плюс
          ambient 0.26, point 0.34 і hemisphere 0.5. Сумарно заливка
          перевищувала ключове світло, тож будь-яка грань, відвернута від
          одного прожектора, потрапляла під другий — тіні між гранями
          заповнювались, і скільки б фасетів не мала геометрія, кристал
          читався рівним. Різниця яскравості між сусідніми площинами — це
          і є те, що робить грань гранню. */}
      <ambientLight intensity={palette.ambient} />
      {/* Сила й колір — із палітри, позиція — спільна. Ніч і полудень
          різняться яскравістю, а не композицією: §10 каже, ЗВІДКИ падає
          ключ, і це властивість сцени, а не пори доби. */}
      {/* Ключ ліворуч-згори і теплий, а не білий (§10 брифу).
          Камера дивиться з +Z на початок координат, тож екранне «ліворуч» —
          це від'ємний X; світло стояло на +3, тобто праворуч.

          1.42 → 1.9. Не «щоб яскравіше»: заливку виміряно, і без цього
          підняття ключ програвав їй. Див. коментар до кореневого світла. */}
      <directionalLight
        position={[...PORTAL_KEY_LIGHT.position]}
        intensity={palette.keyIntensity}
        color={palette.keyColour}
      />
      {/* Не другий ключ, а контровий підсвіт: рівно стільки, щоб тіньовий
          бік не йшов у чорноту. Прохолодний бузковий проти теплого ключа —
          пара, яку вимагає §10; був майже білий рожевий, тобто того ж
          відтінку, що й ключ, і контраст між боками нічого не додавав.
          Стоїть навпроти нового ключа, бо асиметрія — це і є весь сенс. */}
      <directionalLight
        position={[...PORTAL_RIM_LIGHT.position]}
        intensity={palette.rimIntensity}
        color={palette.rimColour}
      />
      {/* Точкового світла тут більше немає. Виміряно занулюванням на живому
          порталі: воно зсувало сцену на 0.02 зі 255, а артефакт — на 0.01,
          тобто нижче за одиницю квантування. Причина арифметична: точкове
          джерело в three має decay 2, а це стояло за чотири одиниці від
          подіуму — 0.16 інтенсивності поділити на шістнадцять. Воно не було
          заслабким налаштуванням, воно було відсутнім. */}
      {/* Заповнювальне світло: без нього грані, повернуті вниз, ідуть у
          суцільний чорний, який читається дірою. «Небо» тут — світло від
          кореня, «земля» — світло, ВІДБИТЕ плато: саме його бачить під
          собою нижній обвід жеоди. Окремою роллю, а не кольором самого
          каменю — див. `groundBounce` у палітрі: коли ці двоє злились,
          різниця сусідніх граней кристала впала нижче порога.

          Самого острова це світло не торкається взагалі — він намальований
          (`portalIsland.ts`), а не освітлений. */}
      <hemisphereLight args={[palette.rootLight, palette.groundBounce, palette.hemisphere]} />

      {world === 'island' && <PortalEnvironment
        seed={seed}
        theme={theme}
        quality={quality}
        reduceMotion={reduceMotion}
        frame={frame}
        aspect={aspect}
        veinBearings={veinBearings}
        veinReach={veinReach}
      />}
      <HeroCrossingLink />
      <InspectView lift={!inspect ? 0 : aspect > 1 ? INSPECT_LIFT_WIDE : INSPECT_LIFT} point={inspect?.point ?? null} target={frame.target} reduceMotion={reduceMotion} />
      <PortalCameraRig
        frame={frame}
        controls={controls}
        pose={shownPose}
        mode={motionMode}
        spin={spin}
        freeCamera={freeCamera}
        handSpin={hand}
        reduceMotion={reduceMotion}
      />

      {children}

      <OrbitControls
        key={freeCamera ? 'free-camera' : 'directed-camera'}
        ref={controls}
        enablePan={freeCamera}
        enableZoom={freeCamera}
        enableRotate={freeCamera}
        enableDamping={!reduceMotion}
        /*
         * Згасання й швидкість повороту живуть у `portalOrbit.ts` разом
         * із таблицею, за якою їх обрано: три застосовує згасання НА
         * КАДР, тож на телефоні з нижчою частотою колишні 0.08 давали за
         * 200 мс лише 39% жесту. Саме це власник назвав «повільним і
         * важким».
         */
        dampingFactor={PORTAL_ORBIT_DAMPING}
        rotateSpeed={portalOrbitRotateSpeed(coarsePointer, freeCamera)}
        zoomSpeed={PORTAL_ZOOM_SPEED}
        panSpeed={0.68}
        screenSpacePanning={freeCamera}
        minDistance={freeCamera ? Math.max(0.6, frame.distance * 0.16) : 0}
        maxDistance={freeCamera ? frame.distance * 3.2 : Infinity}
        // Сцена стоїть на землі: дозволити камері пірнути під підлогу
        // означало б показати виворіт подіуму й вивернуті нормалі поля.
        minPolarAngle={Math.PI * (freeCamera ? 0.06 : 0.22)}
        maxPolarAngle={Math.PI * 0.5}
        // Цілі тут більше немає, і це не пропуск: її щокадру ставить
        // PortalCameraRig, бо вона залежить від пози маршруту (targetHeight),
        // а не лише від кадру. Проп повертав би її до кадру на кожному
        // перемальовуванні — два власники однієї величини.
      />
    </>
  );
}
