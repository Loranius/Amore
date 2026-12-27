// Хід гри: хто зараз діє і що з цього видно. Рушій малює, HUD показує, а
// правила — чисті функції в `core/`.
import { Sound } from './audio/sound';
import type { ZoneContent } from './content/source';
import { AFTER_WHEEL, EMPTY_SHOT, HINTS, INTRO, UI, withGuide } from './content/texts';
import { frameTarget, readDosimeter, SILENT, type Framing } from './core/dosimeter';
import { IDLE_SECONDS, nextHint } from './core/hints';
import { aim, coast, createLook, drag, shortestAngle, stop, type LookState, type Spot } from './core/look';
import { createRng } from './core/rng';
import { EMPTY_PROGRESS, loadProgress, saveProgress, type KeyValueStore, type Progress } from './core/save';
import type { LocationFactory, PhotoTarget, Viewpoint, ZoneLocation } from './locations/types';
import { Engine, type Rect } from './render/engine';
import { Hud, type HudMode } from './ui/hud';

const TAP_SLOP = 9;
const PHOTO_WIDTH = 720;
const AWAKEN_SECONDS = 8;
const EYE_STEP = 0.034;

interface Walk {
  readonly from: Spot;
  readonly to: Viewpoint;
  readonly fromLook: LookState;
  readonly duration: number;
  elapsed: number;
  steps: number;
}

export interface GameOptions {
  readonly host: HTMLElement;
  readonly content: ZoneContent;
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
  private readonly location: ZoneLocation;
  private readonly sound: Sound;
  private readonly canvas = document.createElement('canvas');
  private readonly rng = createRng(12);
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly listeners = new AbortController();
  private readonly observer: ResizeObserver;

  private progress: Progress;
  private mode: HudMode = 'title';
  private point: Viewpoint;
  private eye: Spot;
  private look: LookState;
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
  private raf = 0;
  private width = 1;
  private height = 1;
  private warnedSave = false;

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
    this.location = this.engine.enter(options.createLocation);
    this.sound = new Sound(this.progress.sound);

    const saved = this.location.points.find((p) => p.id === this.progress.point && this.isOpen(p));
    this.point = saved ?? this.location.points[0]!;
    this.eye = this.point.at;
    const facing = aim(this.eye, this.point.facing);
    this.look = createLook(facing.yaw, facing.pitch);
    this.location.guideTo(this.point.guide, true);
    for (const target of this.location.targets) {
      if (this.progress.memories.includes(target.id)) this.awakening.set(target.id, 1);
    }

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
    });
    this.hud.setGuide(this.content.guideName);
    this.hud.setSound(this.progress.sound);
    this.hud.setResume(this.progress.met);
    this.refreshAlbum();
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
      const elapsed = now - this.last;
      this.last = now;
      this.engine.measure(elapsed);
      this.step(Math.min(elapsed / 1000, 0.06));
    };
    this.raf = requestAnimationFrame(loop);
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
    document.addEventListener('touchmove', (event) => event.preventDefault(), { signal, passive: false });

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
    if (this.progress.met) {
      this.setMode('explore');
      return;
    }
    this.setMode('talk');
    await this.hud.talk(INTRO.map((line) => withGuide(line, this.content.guideName)));
    this.save({ met: true, point: this.point.id });
    this.setMode('explore');
    this.hud.hint(HINTS.look, 7);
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
    if (this.mode !== 'explore' || !to || !this.isOpen(to) || !this.point.links.includes(id)) return;
    this.hud.clearHint();
    this.location.guideTo(to.guide, false);
    const distance = Math.hypot(to.at.x - this.eye.x, to.at.z - this.eye.z);
    this.setMode('walk');
    if (this.calm.matches) {
      void this.blink(to);
      return;
    }
    this.walk = {
      from: this.eye,
      to,
      fromLook: this.look,
      duration: Math.min(4.2, Math.max(1.8, distance / 4.6)),
      elapsed: 0,
      steps: 0,
    };
  }

  /** Для тих, кого захитує: перехід через темряву замість ходи. */
  private async blink(to: Viewpoint): Promise<void> {
    await this.hud.fade(true, 220);
    const facing = aim(to.at, to.facing);
    this.eye = to.at;
    this.look = createLook(facing.yaw, facing.pitch);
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
    const memory = this.content.memories.get(target.id);
    if (!memory) throw new Error(`zone: no memory for ${target.id}`);
    const shot = this.engine.capture({ eye: this.eye, look: this.look, lens: this.lens, dim: 1 }, this.time, PHOTO_WIDTH);
    this.look = stop(this.look);
    this.location.awaken(target.id);
    this.awakening.set(target.id, 0);
    // Спогад записано ще до того, як картка виїхала: закрита вкладка його не з'їсть.
    this.save({ memories: [...this.progress.memories, target.id] });
    this.hud.clearHint();
    this.hud.showPrint(memory.photo, memory.caption, shot);
    this.refreshAlbum();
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
    const id = this.progress.memories.at(-1);
    const memory = id === undefined ? undefined : this.content.memories.get(id);
    if (this.mode !== 'explore' || !memory) return;
    this.hud.showPrint(memory.photo, memory.caption, null);
    this.setMode('print');
  }

  private async awakened(): Promise<void> {
    this.setMode('talk');
    await this.hud.talk(AFTER_WHEEL);
    this.setMode('explore');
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
      inReach: target !== null && Math.hypot(target.at.x - this.eye.x, target.at.z - this.eye.z) <= target.reach,
      cameraUp: this.mode === 'camera',
      framing,
      facing: target !== null && Math.abs(shortestAngle(this.look.yaw, aim(this.eye, target.at).yaw)) < 0.6,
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

  private isOpen(point: Viewpoint): boolean {
    return point.after === undefined || this.progress.memories.includes(point.after);
  }

  private target(): PhotoTarget | null {
    return this.location.targets.find((t) => !this.progress.memories.includes(t.id)) ?? null;
  }

  private framing(target: PhotoTarget): Framing {
    const half = this.engine.lensHalfAngles(this.lens);
    return frameTarget(this.look, this.eye, target.at, target.reach, half.horizontal, half.vertical);
  }

  private refreshAlbum(): void {
    const id = this.progress.memories.at(-1);
    this.hud.setAlbum(id === undefined ? null : this.content.memories.get(id)?.photo ?? null);
    this.hud.setAgain(id !== undefined);
  }

  // ── Кадр ────────────────────────────────────────────────

  private step(dt: number): void {
    this.time += dt;
    if (this.walk) this.stepWalk(this.walk, dt);
    else if (this.pointers.size === 0) this.look = coast(this.look, dt);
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
      this.awakening.size > 0,
    );
    const life = this.awakening.size === 0 ? 0 : Math.max(...this.awakening.values());
    this.sound.setLife(Math.max(life, this.mode === 'camera' ? 0.85 : 0, this.mode === 'print' ? 0.55 : 0));
    this.sound.update();
    this.stepHud(dt);
  }

  private stepWalk(walk: Walk, dt: number): void {
    walk.elapsed += dt;
    const t = Math.min(1, walk.elapsed / walk.duration);
    const eased = t * t * (3 - 2 * t);
    const { from, to } = walk;
    const stride = walk.elapsed * Math.PI * 1.9;
    const settle = Math.sin(t * Math.PI);
    this.eye = {
      x: from.x + (to.at.x - from.x) * eased + Math.sin(stride) * 0.018 * settle,
      y: to.at.y + Math.abs(Math.sin(stride)) * EYE_STEP * settle - EYE_STEP * 0.5 * settle,
      z: from.z + (to.at.z - from.z) * eased,
    };
    const steps = Math.floor(stride / Math.PI);
    if (steps > walk.steps) {
      walk.steps = steps;
      this.sound.step();
    }
    const facing = aim(to.at, to.facing);
    this.look = createLook(
      walk.fromLook.yaw + shortestAngle(walk.fromLook.yaw, facing.yaw) * eased,
      walk.fromLook.pitch + (facing.pitch - walk.fromLook.pitch) * eased,
    );
    if (t < 1) return;
    this.eye = to.at;
    this.arrive(to);
  }

  private stepAwakening(dt: number): void {
    const { uZones, uWaveGlow, uSkyLife } = this.engine.materials.uniforms;
    let sky = 0;
    let glow = 0;
    this.location.targets.forEach((target, i) => {
      const before = this.awakening.get(target.id);
      const zone = uZones.value[i];
      if (before === undefined || !zone) return;
      let life = before;
      // Хвиля чекає, доки картку закрито: оживає на очах, а не за папером.
      if (before < 1 && this.mode !== 'print') {
        life = Math.min(1, before + dt / (this.calm.matches ? 2 : AWAKEN_SECONDS));
        this.awakening.set(target.id, life);
        if (life === 1) void this.awakened();
      }
      zone.set(target.origin.x, target.origin.y, target.origin.z, life === 0 ? 0 : 8 + (target.spread - 8) * life ** 2.1);
      sky = Math.max(sky, Math.min(1, Math.max(0, (life - 0.12) / 0.6)));
      if (life > 0 && life < 1) glow = Math.max(glow, Math.min(1, life * 12) * (1 - life));
    });
    uSkyLife.value = sky * sky * (3 - 2 * sky);
    uWaveGlow.value = glow * 0.85;
  }

  private stepHud(dt: number): void {
    const target = this.target();
    const searching = target !== null && (this.mode === 'explore' || this.mode === 'camera' || this.mode === 'walk');
    const reading = target && searching ? readDosimeter(this.look, this.eye, target.at, target.reach) : SILENT;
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
    const open = this.location.points.filter((p) => this.point.links.includes(p.id) && this.isOpen(p));
    this.hud.setHotspots(open.flatMap((p) => {
      const at = this.engine.project({ x: p.at.x, y: 0.02, z: p.at.z });
      if (!at || at.x < -60 || at.x > this.width + 60) return [];
      const distance = Math.hypot(p.at.x - this.eye.x, p.at.z - this.eye.z);
      return [{ id: p.id, label: p.label, x: at.x, y: at.y, scale: Math.min(1.25, Math.max(0.62, 13 / distance)) }];
    }));
    const { guide } = this.point;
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
