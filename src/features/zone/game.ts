// Хід гри: хто зараз діє і що з цього видно. Рушій малює, HUD показує, а
// правила — чисті функції в `core/`.
import { Sound } from './audio/sound';
import type { Memory, ZoneContent } from './content/source';
import { CASES, type Finding } from './content/cases';
import { EMPTY_SHOT, HINTS, INTRO, UI, withGuide } from './content/texts';
import { frameStep } from './core/clock';
import { createFps, rewarmFps, sampleFps, type FpsState } from './core/fps';
import { frameTarget, readDosimeter, SILENT, type Framing } from './core/dosimeter';
import { IDLE_SECONDS, nextHint } from './core/hints';
import { isClosed, isReachable, nextOpen } from './core/journey';
import { aim, aimAhead, coast, createLook, glance, drag, shortestAngle, stop, type LookState, type Spot } from './core/look';
import { createRng } from './core/rng';
import { guideSpot, routeTo, strideAt, strideOf, type Route, type Stride } from './core/route';
import { EMPTY_PROGRESS, loadProgress, saveProgress, type KeyValueStore, type Progress } from './core/save';
import { PLACES, type Place } from './locations';
import type { LocationFactory, PhotoTarget, Viewpoint, ZoneLocation } from './locations/types';
import { Engine, type Rect } from './render/engine';
import { Hud, type HudMode } from './ui/hud';
import { showFatal, showLoading } from './ui/loading';

const TAP_SLOP = 9;
const PHOTO_WIDTH = 720;
/** Скільки котиться хвиля: доказ оживляє куточок, артефакт — усе довкола. */
const AWAKEN_SECONDS = { clue: 2.6, artefact: 8 } as const;
/** Метрів за секунду. */
const WALK_SPEED = 4.4;
const EYE_STEP = 0.034;

interface Walk {
  readonly from: Spot;
  readonly to: Viewpoint;
  readonly fromLook: LookState;
  readonly toLook: LookState;
  readonly distance: number;
  readonly stride: Stride;
  readonly duration: number;
  elapsed: number;
  steps: number;
}

export interface GameOptions {
  readonly host: HTMLElement;
  readonly content: ZoneContent;
  readonly place: Place;
  readonly createLocation: LocationFactory;
  readonly store: KeyValueStore | null;
  readonly level?: number;
  readonly lockLevel?: boolean;
}

export class Game {
  readonly engine: Engine;
  readonly hud: Hud;
  private readonly host: HTMLElement;
  private readonly content: ZoneContent;
  private readonly store: KeyValueStore | null;
  private place: Place;
  /** null — у дорозі: стара вже звільнила пам'ять, нова ще їде. */
  private stage: ZoneLocation | null = null;
  private readonly sound: Sound;
  private readonly canvas = document.createElement('canvas');
  private readonly rng = createRng(12);
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly listeners = new AbortController();
  private readonly observer: ResizeObserver;

  private progress: Progress;
  private mode: HudMode = 'title';
  private point!: Viewpoint;
  private eye!: Spot;
  private look!: LookState;
  private lens: Rect = { x: 0, y: 0, width: 1, height: 1 };
  private raised = 0;
  private walk: Walk | null = null;
  private readonly awakening = new Map<string, number>();
  private readonly pointers = new Map<number, { x: number; y: number; travelled: number }>();
  private suppressClick = false;
  private lastMove = 0;
  private untilTick = 0.5;
  private idle = 0;
  private time = 0;
  private last = 0;
  /** Куди погляд пливе сам, доки палець його не перехопить. */
  private gaze: LookState | null = null;
  private raf = 0;
  private width = 1;
  private height = 1;
  private warnedSave = false;
  /** null — лічильник не показуємо: вмикають його в «Справі», і до перезавантаження. */
  private fps: FpsState | null = null;

  constructor(options: GameOptions) {
    this.host = options.host;
    this.content = options.content;
    this.store = options.store;
    this.progress = loadProgress(options.store);
    this.canvas.className = 'zone-canvas';
    this.engine = new Engine({
      canvas: this.canvas,
      ...(options.level === undefined ? {} : { level: options.level }),
      lockLevel: options.lockLevel ?? false,
    });
    this.sound = new Sound(this.progress.sound);
    this.place = options.place;
    this.settle(options.createLocation);

    this.hud = new Hud({
      onStart: () => void this.start(),
      onSound: () => this.toggleSound(),
      onCamera: () => this.raiseCamera(),
      onShutter: () => this.shoot(),
      onLower: () => this.lowerCamera(),
      onWalk: (id) => this.walkTo(id),
      onGuide: () => this.hint(),
      onPrintClosed: () => this.closePrint(),
      onReopenPrint: () => this.reopenPrint(),
      onAgain: () => this.restart(),
      onCase: () => this.openCase(),
      onCaseClosed: () => this.leaveCase(),
      onTravel: (id) => void this.travel(id),
      onFps: () => this.toggleFps(),
    });
    this.hud.setGuide(this.content.guideName);
    this.hud.setSound(this.progress.sound);
    this.hud.setResume(this.progress.met);
    this.refreshCase();
    this.host.append(this.canvas, this.hud.root);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(this.host);
    this.listen();
    this.resize();
  }

  run(): void {
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const { elapsed, dt } = frameStep(now, this.last);
      this.last = now;
      if (this.stage) this.engine.measure(elapsed);
      if (this.fps && this.stage) this.countFps(sampleFps(this.fps, elapsed));
      this.step(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private countFps(next: FpsState): void {
    const fresh = next.now !== null && next.windowMs === 0 && next.warmup <= 0;
    this.fps = next;
    if (fresh) this.hud.setFps(`${next.now} кадр/с\nнайменше ${next.lowest} · ×${this.engine.stats.pixelRatio}`);
  }

  private toggleFps(): void {
    this.fps = this.fps ? null : createFps();
    this.hud.setFps(this.fps ? 'рахую…' : null);
    this.leaveCase();
  }

  private get location(): ZoneLocation {
    if (!this.stage) throw new Error('zone: між локаціями питати нема в кого');
    return this.stage;
  }

  /** Стати в локації: на збережену точку, з усім, що тут уже оживлено. */
  private settle(createLocation: LocationFactory): void {
    const location = this.stage = this.engine.enter(createLocation);
    this.point = location.points.find((p) => p.id === this.progress.point) ?? location.points[0]!;
    this.eye = this.point.at;
    const facing = aim(this.eye, this.point.facing);
    // Перший кадр гри — листівка, а далі погляд одразу шукає дорогу.
    this.look = this.progress.met ? this.lookFrom(this.point) : createLook(facing.yaw, facing.pitch);
    this.gaze = null;
    this.walk = null;
    this.raised = 0;
    this.sendGuide(this.point, true);
    this.awakening.clear();
    for (const { id } of location.targets) if (this.progress.memories.includes(id)) this.awakening.set(id, 1);
  }

  // ── Події ───────────────────────────────────────────────

  private listen(): void {
    const { signal } = this.listeners;
    const { host } = this;
    host.addEventListener('pointerdown', (event) => {
      this.sound.unlock();
      if (this.pointers.size > 0 || !this.canLook()) return;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, travelled: 0 });
      this.suppressClick = false;
      this.look = stop(this.look);
      this.lastMove = event.timeStamp;
    }, { signal });
    window.addEventListener('pointermove', (event) => {
      const pointer = this.pointers.get(event.pointerId);
      if (!pointer || !this.canLook()) return;
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.travelled += Math.hypot(dx, dy);
      if (pointer.travelled > TAP_SLOP) {
        this.suppressClick = true;
        this.idle = 0;
      }
      this.look = drag(this.look, dx, dy, (event.timeStamp - this.lastMove) / 1000, this.engine.radiansPerPixel);
      this.lastMove = event.timeStamp;
    }, { signal });
    const release = (event: PointerEvent) => {
      // Safari дозволяє звук на піднятті пальця, а не на дотику.
      this.sound.unlock();
      if (!this.pointers.delete(event.pointerId)) return;
      // Палець зупинився перед тим, як піднятись, — погляд теж стоїть.
      if (event.timeStamp - this.lastMove > 70) this.look = stop(this.look);
    };
    window.addEventListener('pointerup', release, { signal });
    window.addEventListener('pointercancel', release, { signal });
    // Потягнули, почавши з кнопки: це погляд, а не натиск.
    host.addEventListener('click', (event) => {
      if (!this.suppressClick) return;
      this.suppressClick = false;
      event.stopPropagation();
      event.preventDefault();
    }, { signal, capture: true });

    // Safari: щипок і подвійний дотик не мають збільшувати сторінку.
    for (const type of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) {
      document.addEventListener(type, (event) => event.preventDefault(), { signal, passive: false });
    }
    document.addEventListener('touchmove', (event) => {
      // Тека зі справою довша за екран — її гортають.
      if (!(event.target as Element).closest?.('.zone-case-folder')) event.preventDefault();
    }, { signal, passive: false });

    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.mode === 'camera') this.lowerCamera();
      const step = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[event.key];
      if (!step || !this.canLook()) return;
      event.preventDefault();
      this.look = createLook(this.look.yaw + step[0]!, this.look.pitch + step[1]!);
    }, { signal });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(this.raf);
        this.sound.suspend();
      } else {
        this.sound.unlock();
        this.run();
      }
    }, { signal });

    // iOS може забрати графіку в тла вкладки. Прогрес збережено, тож чисте
    // перезавантаження надійніше за спробу воскресити половину сцени.
    this.canvas.addEventListener('webglcontextlost', (event) => event.preventDefault(), { signal });
    this.canvas.addEventListener('webglcontextrestored', () => window.location.reload(), { signal });
  }

  private canLook(): boolean {
    // Поки місто оживає, роззиратись можна: заради цього кадр і робили.
    return this.mode === 'explore' || this.mode === 'camera' || this.mode === 'talk' || (this.mode === 'walk' && !this.walk);
  }

  private setMode(mode: HudMode): void {
    this.mode = mode;
    this.idle = 0;
    this.hud.setMode(mode);
  }

  private resize(): void {
    this.width = this.host.clientWidth;
    this.height = this.host.clientHeight;
    this.engine.resize(this.width, this.height);
    this.hud.measure();
    // Видошукач 4:5 — як і відбиток, що з нього вийде.
    const top = 74, bottom = 178;
    const width = Math.min(this.width * 0.86, (this.height - top - bottom) * 0.8, 520);
    const height = width * 1.25;
    this.lens = {
      x: Math.round((this.width - width) / 2),
      y: Math.round(top + (this.height - top - bottom - height) / 2),
      width: Math.round(width),
      height: Math.round(height),
    };
  }

  // ── Дії ─────────────────────────────────────────────────

  private async start(): Promise<void> {
    if (this.mode !== 'title') return;
    this.sound.unlock();
    await this.brief();
  }

  /** Перша розмова на місці: знайомство, якщо його ще не було, і сама справа. */
  private async brief(): Promise<void> {
    // Старий запис місця не називає: без цього рядка закрита справа після
    // перезавантаження відправила б до іншої локації.
    if (this.progress.place !== this.place.id) this.save({ place: this.place.id });
    const { met, briefed, memories } = this.progress;
    const known = briefed.includes(this.place.id) || this.place.targets.some((id) => memories.includes(id));
    if (met && known) {
      this.setMode('explore');
      return;
    }
    const lines = CASES[this.place.id].brief;
    this.gaze = this.lookAtGuide();
    this.setMode('talk');
    await this.hud.talk((met ? lines : [...INTRO.greeting, ...lines, ...INTRO.rules]).map((line) => withGuide(line, this.content.guideName)));
    this.gaze = this.lookFrom(this.point);
    this.save({ met: true, place: this.place.id, briefed: [...new Set([...briefed, this.place.id])], point: this.point.id });
    this.setMode('explore');
    if (!met) this.hud.hint(HINTS.look, 7);
  }

  /** До іншої справи. Старе місце звільняє пам'ять раніше, ніж нове її просить. */
  private async travel(id: string): Promise<void> {
    const to = PLACES.find((place) => place.id === id);
    if ((this.mode !== 'explore' && this.mode !== 'case') || !to || to === this.place || !isReachable(to, PLACES, this.progress)) return;
    this.hud.clearHint();
    this.setMode('travel');
    await this.hud.fade(true, 320);
    this.place = to;
    // Записано одразу: якщо зв'язок зникне, перезавантаження продовжить дорогу.
    this.save({ place: to.id, point: null });
    this.stage = null;
    if (this.fps) this.fps = rewarmFps(this.fps);
    this.engine.leave();
    const loading = showLoading(this.host, CASES[to.id].loading);
    try {
      this.settle(await to.load(loading.set));
    } catch (error) {
      console.error('[zone] не доїхала', error);
      this.dispose();
      showFatal(this.host, UI.loadFailed, true);
      return;
    }
    this.refreshCase();
    this.last = performance.now();
    this.step(0);
    loading.remove();
    await this.hud.fade(false, 420);
    await this.brief();
  }

  private toggleSound(): void {
    const sound = !this.progress.sound;
    this.sound.unlock();
    this.sound.setEnabled(sound);
    this.hud.setSound(sound);
    this.save({ sound });
  }

  private raiseCamera(): void {
    if (this.mode !== 'explore') return;
    this.hud.clearHint();
    this.setMode('camera');
  }

  private lowerCamera(): void {
    if (this.mode !== 'camera') return;
    this.hud.clearHint();
    this.setMode('explore');
  }

  private walkTo(id: string): void {
    const to = this.location.points.find((p) => p.id === id);
    if (this.mode !== 'explore' || !to || !this.point.links.includes(id)) return;
    this.hud.clearHint();
    const distance = Math.hypot(to.at.x - this.eye.x, to.at.z - this.eye.z);
    this.setMode('walk');
    if (this.calm.matches) {
      void this.blink(to);
      return;
    }
    const stride = strideOf(distance);
    this.sendGuide(to, false);
    this.gaze = null;
    this.walk = {
      from: this.eye,
      to,
      fromLook: this.look,
      toLook: this.lookFrom(to),
      distance,
      stride,
      duration: Math.max(1.8, stride.length / WALK_SPEED),
      elapsed: 0,
      steps: 0,
    };
  }

  /** Для тих, кого захитує: перехід через темряву замість ходи. */
  private async blink(to: Viewpoint): Promise<void> {
    await this.hud.fade(true, 220);
    this.eye = to.at;
    this.look = this.lookFrom(to);
    this.sendGuide(to, true);
    this.arrive(to);
    await this.hud.fade(false, 260);
  }

  private arrive(to: Viewpoint): void {
    this.walk = null;
    this.point = to;
    this.save({ point: to.id });
    this.setMode('explore');
  }

  private shoot(): void {
    if (this.mode !== 'camera') return;
    this.sound.shutter();
    this.hud.flashNow();
    const target = this.target();
    const framing = target ? this.framing(target) : 'off';
    if (!target || framing !== 'locked') {
      this.hud.hint(target ? EMPTY_SHOT[framing === 'far' ? 'far' : 'off'] : HINTS.rest, 6);
      return;
    }
    const finding = this.finding(target.id);
    const memory = this.content.memories.get(target.id);
    if (target.kind === 'artefact' && !memory) throw new Error(`zone: no memory for ${target.id}`);
    const shot = this.engine.capture({ eye: this.eye, look: this.look, lens: this.lens, dim: 1 }, this.time, PHOTO_WIDTH);
    this.look = stop(this.look);
    this.location.awaken(target.id);
    this.awakening.set(target.id, 0);
    // Знахідку записано ще до того, як картка виїхала: закрита вкладка її не з'їсть.
    this.save({ memories: [...this.progress.memories, target.id] });
    this.hud.clearHint();
    if (memory) this.hud.showPrint(memory.photo, memory.caption, shot);
    else this.hud.showEvidence(finding.title, shot);
    this.refreshCase();
    this.setMode('print');
  }

  private closePrint(): void {
    if (this.mode !== 'print') return;
    this.raised = 0;
    this.setMode('walk');
    const waking = [...this.awakening].some(([, life]) => life < 1);
    if (!waking) this.setMode('explore');
  }

  private reopenPrint(): void {
    const memory = this.lastMemory();
    if (this.mode !== 'explore' || !memory) return;
    this.hud.showPrint(memory.photo, memory.caption, null);
    this.setMode('print');
  }

  private async awakened(target: PhotoTarget): Promise<void> {
    this.sendGuide(this.point, false);
    this.setMode('talk');
    await this.hud.talk(this.finding(target.id).after);
    this.setMode('explore');
  }

  private openCase(): void {
    if (this.mode !== 'explore') return;
    this.hud.clearHint();
    this.setMode('case');
    this.hud.openCase();
  }

  private leaveCase(): void {
    if (this.mode === 'case') this.setMode('explore');
  }

  private restart(): void {
    this.save({ ...EMPTY_PROGRESS, sound: this.progress.sound });
    window.location.reload();
  }

  private hint(): void {
    if (this.mode !== 'explore' && this.mode !== 'camera') return;
    this.idle = 0;
    const target = this.target();
    const framing = target ? this.framing(target) : 'off';
    const id = nextHint({
      done: target === null,
      inReach: target !== null && Math.hypot(target.at.x - this.eye.x, target.at.z - this.eye.z) <= this.reachOf(target),
      cameraUp: this.mode === 'camera',
      framing,
      facing: target !== null && Math.abs(shortestAngle(this.look.yaw, aim(this.eye, this.route(this.point.id)?.next?.at ?? target.at).yaw)) < 0.6,
    });
    this.hud.hint(HINTS[id]);
  }

  private save(change: Partial<Progress>): void {
    this.progress = { ...this.progress, ...change };
    if (saveProgress(this.store, this.progress) || this.warnedSave) return;
    this.warnedSave = true;
    this.hud.warn(UI.noSave);
  }

  // ── Стан ────────────────────────────────────────────────

  private finding(id: string): Finding {
    const finding = CASES[this.place.id].findings[id];
    if (!finding) throw new Error(`zone: no words for ${id}`);
    return finding;
  }

  private lastMemory(): Memory | undefined {
    const id = this.progress.memories.filter((found) => this.content.memories.has(found)).at(-1);
    return id === undefined ? undefined : this.content.memories.get(id);
  }

  /** Дорога до наступної знахідки; null — усе знайдено. */
  private route(from: string): Route<Viewpoint> | null {
    const target = this.target();
    return target && routeTo(this.location.points, from, target.at, target.reach, target.sees);
  }

  /** Щойно дійшли: погляд уже там, куди йти далі або що знімати. */
  private lookFrom(point: Viewpoint): LookState {
    const next = this.route(point.id)?.next;
    const facing = next ? aimAhead(point.at, next.at) : aim(point.at, point.facing);
    return createLook(facing.yaw, facing.pitch);
  }

  /** Погляд на провідницю: вона вгорі кадру, під нею стає картка з її словами. */
  private lookAtGuide(): LookState {
    const { x, z } = this.guideAt(this.point);
    const { yaw, pitch } = aim(this.eye, { x, y: 0.65, z });
    return createLook(yaw, pitch - 0.16);
  }

  private guideAt(point: Viewpoint): { readonly x: number; readonly z: number } {
    if (point.post) return point.post;
    const next = this.route(point.id)?.next;
    return next ? guideSpot(point.at, next.at) : guideSpot(point.at, this.target()?.at ?? point.facing, 3.4, 1.5);
  }

  private sendGuide(point: Viewpoint, instant: boolean): void {
    this.location.guideTo(this.guideAt(point), instant);
  }

  private target(): PhotoTarget | null {
    return this.location.targets.find((t) => !this.progress.memories.includes(t.id)) ?? null;
  }

  /** Крізь стіну фотоапарат не дістає, хоч би як близько було. */
  private reachOf({ reach, sees }: PhotoTarget): number {
    return sees && !sees.includes(this.point.id) ? 0 : reach;
  }

  private framing(target: PhotoTarget): Framing {
    const half = this.engine.lensHalfAngles(this.lens);
    const through = { ...this.look, pitch: this.look.pitch + half.lift };
    return frameTarget(through, this.eye, target.at, this.reachOf(target), half.horizontal, half.vertical);
  }

  private refreshCase(): void {
    const found = new Set(this.progress.memories);
    this.hud.setAlbum(this.lastMemory()?.photo ?? null);
    this.hud.setAgain(found.size > 0);
    this.hud.setCase(CASES[this.place.id].title, this.location.targets.map(({ id, kind }) => ({
      kind, found: found.has(id) ? this.finding(id) : null,
    })));
    this.hud.setPlaces(PLACES.map((place) => ({
      id: place.id,
      name: CASES[place.id].place,
      state: place === this.place ? 'here' : !isReachable(place, PLACES, this.progress) ? 'sealed' : isClosed(place, this.progress) ? 'closed' : 'open',
    })));
    const next = isClosed(this.place, this.progress) ? nextOpen(PLACES, this.progress) : null;
    this.hud.setNext(next && { id: next.id, name: CASES[next.id].place });
  }

  // ── Кадр ────────────────────────────────────────────────

  private step(dt: number): void {
    if (!this.stage) return;
    this.time += dt;
    if (this.walk) this.stepWalk(this.walk, dt);
    else if (this.pointers.size > 0) this.gaze = null;
    else if (this.gaze) {
      this.look = glance(this.look, this.gaze, dt);
      if (this.look === this.gaze) this.gaze = null;
    } else this.look = coast(this.look, dt);
    // На титулі погляд ледь дихає: кадр живий, хоч місто й завмерло.
    const view = this.mode === 'title' && !this.calm.matches
      ? { ...this.look, yaw: this.look.yaw + Math.sin(this.time * 0.16) * 0.05 }
      : this.look;

    this.stepAwakening(dt);
    this.location.update({ time: this.time, dt, eye: this.eye, life: this.awakening });

    const up = this.mode === 'camera' ? 1 : 0;
    this.raised += (up - this.raised) * (1 - Math.exp(-dt * 11));
    this.engine.render(
      { eye: this.eye, look: view, lens: this.mode === 'camera' ? this.lens : null, dim: this.raised },
      this.time,
    );
    // Музика повертається з артефактом; доказ додає лише кілька нот.
    const life = Math.max(0, ...this.location.targets.map((t) => (this.awakening.get(t.id) ?? 0) * (t.kind === 'artefact' ? 1 : 0.3)));
    this.sound.setLife(Math.max(life, this.mode === 'camera' ? 0.85 : 0, this.mode === 'print' ? 0.55 : 0));
    this.sound.update();
    this.stepHud(dt);
  }

  private stepWalk(walk: Walk, dt: number): void {
    walk.elapsed += dt;
    const t = Math.min(1, walk.elapsed / walk.duration);
    const eased = t * t * (3 - 2 * t);
    const { from, to, distance } = walk;
    const { share, dark } = strideAt(walk.stride, distance, eased * walk.stride.length);
    const pace = walk.elapsed * Math.PI * 1.9;
    const settle = Math.sin(t * Math.PI);
    this.hud.setVeil(dark);
    this.eye = {
      x: from.x + (to.at.x - from.x) * share + Math.sin(pace) * 0.018 * settle,
      y: to.at.y + Math.abs(Math.sin(pace)) * EYE_STEP * settle - EYE_STEP * 0.5 * settle,
      z: from.z + (to.at.z - from.z) * share,
    };
    const steps = Math.floor(pace / Math.PI);
    if (steps > walk.steps) {
      walk.steps = steps;
      this.sound.step();
    }
    // Спершу повертаємось обличчям до дороги, під кінець — туди, що далі.
    const road = aim(from, to.at);
    const turn = Math.min(1, t / 0.3), rest = Math.max(0, (t - 0.62) / 0.38);
    const ease = (v: number) => v * v * (3 - 2 * v);
    const yaw = walk.fromLook.yaw + shortestAngle(walk.fromLook.yaw, road.yaw) * ease(turn);
    const pitch = walk.fromLook.pitch * (1 - ease(turn)) + 0.03 * ease(turn);
    this.look = createLook(
      yaw + shortestAngle(yaw, walk.toLook.yaw) * ease(rest),
      pitch + (walk.toLook.pitch - pitch) * ease(rest),
    );
    if (t < 1) return;
    this.eye = to.at;
    this.arrive(to);
  }

  private stepAwakening(dt: number): void {
    const { uZones, uStir, uWaveGlow, uSkyLife } = this.engine.materials.uniforms;
    let sky = 0;
    let glow = 0;
    this.location.targets.forEach((target, i) => {
      const before = this.awakening.get(target.id);
      const zone = uZones.value[i];
      if (before === undefined || !zone) return;
      let life = before;
      // Хвиля чекає, доки картку закрито: оживає на очах, а не за папером.
      if (before < 1 && this.mode !== 'print') {
        life = Math.min(1, before + dt / (this.calm.matches ? 2 : AWAKEN_SECONDS[target.kind]));
        this.awakening.set(target.id, life);
        if (life === 1) void this.awakened(target);
      }
      // Хвиля починається з цятки: у кімнаті вісім метрів накрили б одразу все.
      const from = Math.min(8, target.spread - 3);
      zone.set(target.origin.x, target.origin.y, target.origin.z, life === 0 ? 0 : from + (target.spread - from) * life ** (target.kind === 'clue' ? 1.2 : 2.6));
      uStir.value[i] = Math.min(1, (1 - life) * 8);
      if (target.kind === 'artefact') sky = Math.max(sky, Math.min(1, Math.max(0, (life - 0.12) / 0.6)));
      if (life > 0 && life < 1) glow = Math.max(glow, Math.min(1, life * 12) * (1 - life));
    });
    uSkyLife.value = sky * sky * (3 - 2 * sky);
    uWaveGlow.value = glow * 0.85;
  }

  private stepHud(dt: number): void {
    const target = this.target();
    const searching = target !== null && (this.mode === 'explore' || this.mode === 'camera' || this.mode === 'walk');
    const route = searching ? this.route(this.point.id) : null;
    const reading = target && route
      ? readDosimeter(this.look, this.eye, route.next?.at ?? target.at, target.reach, route.next ? route.distance : undefined)
      : SILENT;
    this.hud.setReading(reading, searching);
    if (searching) {
      this.untilTick -= dt * reading.ticksPerSecond;
      if (this.untilTick <= 0) {
        // Лічильник клацає нерівно — інакше це метроном.
        this.untilTick = 0.35 + this.rng() * 1.3;
        this.sound.tick(reading.strength);
        this.hud.tick();
      }
    }
    if (this.mode === 'camera') this.hud.setLens(this.lens, target ? this.framing(target) : 'off');
    if (this.mode === 'explore') this.placeHotspots();
    if (this.mode === 'explore' || this.mode === 'camera') {
      this.idle += dt;
      if (this.idle > IDLE_SECONDS && target) this.hint();
    }
  }

  private placeHotspots(): void {
    const open = this.location.points.filter((p) => this.point.links.includes(p.id));
    this.hud.setHotspots(open.flatMap((p) => {
      const at = this.engine.project({ x: p.at.x, y: 0.02, z: p.at.z });
      if (!at || at.x < -60 || at.x > this.width + 60) return [];
      const distance = Math.hypot(p.at.x - this.eye.x, p.at.z - this.eye.z);
      return [{ id: p.id, label: p.label, x: at.x, y: at.y, scale: Math.min(1.25, Math.max(0.5, 13 / distance)) }];
    }), this.width);
    const guide = this.guideAt(this.point);
    const at = this.engine.project({ x: guide.x, y: 0.5, z: guide.z });
    const distance = Math.hypot(guide.x - this.eye.x, guide.z - this.eye.z);
    this.hud.setGuideSpot(at ? { x: at.x, y: at.y, size: Math.max(56, (1.15 / distance) * this.height * 0.77) } : null);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.listeners.abort();
    this.observer.disconnect();
    this.sound.suspend();
    this.engine.dispose();
    this.hud.root.remove();
    this.canvas.remove();
  }
}
