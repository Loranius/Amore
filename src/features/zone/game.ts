// Хід гри: хто зараз діє і що з цього видно. Рушій малює, HUD показує, а
// правила — чисті функції в `core/`.
import { Sound } from './audio/sound';
import type { ContentSource, Memory, ZoneContent } from './content/source';
import { CASES, type Finding } from './content/cases';
import { clearOwnFrame, loadOwnFrame, prepareOwnFrame, saveOwnFrame } from './content/ownFrame';
import { CASE, DARKROOM, EMPTY_SHOT, FINALE as FINALE_WORDS, HINTS, INTRO, OFF_DUTY, UI, WAITING, withGuide } from './content/texts';
import { frameStep } from './core/clock';
import { lensOn } from './core/lens';
import { FULL_PACE } from './core/pace';
import { createFps, rewarmFps, sampleFps, type FpsState } from './core/fps';
import { darkroomStep, OWN_FRAME, type DarkroomStep } from './core/darkroom';
import { frameTarget, readDosimeter, SILENT, type Framing, type Reading } from './core/dosimeter';
import { SNORE_PACE } from './locations/dog';
import { IDLE_SECONDS, nextHint, SLEEP_SECONDS } from './core/hints';
import { isClosed, isReachable, nextOpen } from './core/journey';
import { aim, aimAhead, coast, createLook, glance, drag, shortestAngle, stop, type LookState, type Spot } from './core/look';
import { createRng } from './core/rng';
import { along, guideSpot, pathOf, routeTo, walkSeconds, type Path, type Route } from './core/route';
import { EMPTY_PROGRESS, loadProgress, savedText, saveProgress, type KeyValueStore, type Progress } from './core/save';
import { DARKROOM_PLACE, FINALE, PLACES, SUPPER, type Place } from './locations';
import { CROWD } from './locations/final/layout';
import type { LocationFactory, PhotoTarget, Viewpoint, ZoneLocation } from './locations/types';
import { Engine, type Rect } from './render/engine';
import type { Stage } from './content/vault';
import { FINDS_AT, type Find } from './story/finds';
import { openBoard, stepAt, type Step } from './story/rules';
import { ALL_SECRETS, FILM, SECRETS_AT, SECRET_WORDS, type Secret } from './story/secrets';
import { closeUp, drawFind } from './story/sheets';
import { BOARDS, CARDS, CONFESSION, FINDS, PLOTS, RIDDLES, STORY, withPraise, type PlotWords } from './story/words';
import { Hud, type CaseEntry, type HudMode } from './ui/hud';
import { showFatal, showLoading } from './ui/loading';

/** Ближче її вже закривала б картка зі словами. */
const FEET = 2.4;
const TAP_SLOP = 9;
const PHOTO_WIDTH = 720;
/** Скільки котиться хвиля: доказ оживляє куточок, артефакт — усе довкола. */
const AWAKEN_SECONDS = { clue: 2.6, artefact: 8 } as const;
/** Метрів за секунду. */
const EYE_STEP = 0.034;
/** Як часто, чекаючи на наступний етап, гра сама питає, чи його відкрили. */
const NEWS_EVERY = 25000;

interface Walk {
  readonly from: Spot;
  readonly to: Viewpoint;
  readonly path: Path;
  readonly duration: number;
  elapsed: number;
  steps: number;
}

export interface GameOptions {
  readonly host: HTMLElement;
  readonly source: ContentSource;
  readonly content: ZoneContent;
  /** До якого етапу дня відкрито. */
  readonly opened: Stage;
  readonly place: Place;
  readonly createLocation: LocationFactory;
  readonly store: KeyValueStore | null;
  readonly level?: number;
  readonly lockLevel?: boolean;
  /** Скільки телефон дає на кадр, мс (`core/pace`). */
  readonly pace?: number;
}

export class Game {
  readonly engine: Engine;
  readonly hud: Hud;
  private readonly host: HTMLElement;
  private readonly source: ContentSource;
  /** Обидва ростуть, коли відкривається наступний етап. */
  private content: ZoneContent;
  private opened: Stage;
  private asking = false;
  private newsTimer = 0;
  /** Наш останній запис: інший на його місці — грали в новішій вкладці. */
  private written: string | null;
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
  /** Колесо рушає, лише коли на нього глянули: інакше воно розгорілось би за спиною. */
  private wheelWaits = false;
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
  /** Її кадр: адреса картинки, поки він є. */
  private ownUrl: string | null = null;
  /** Скільки секунд ніхто не торкався екрана. */
  private still = 0;
  private untilSnore = 0;
  private petted = 0;
  private naps = 0;
  /** Що записати, коли папір проявиться, і куди вести, коли картку закрито. */
  private onPaper: { readonly developed: () => void; readonly closed: () => void } | null = null;
  /** Скільки разів спитали, де слід: на третій прилад здається й веде до нього. */
  private asked = 0;
  /** Дошку відклали: доки не поїдемо далі, велика кнопка її не нав'язує. */
  private boardLater = false;
  /** Куди веде велика кнопка. */
  private onNext: (() => void) | null = null;

  constructor(options: GameOptions) {
    this.host = options.host;
    this.source = options.source;
    this.content = options.content;
    this.opened = options.opened;
    this.written = savedText(options.store);
    this.store = options.store;
    this.progress = loadProgress(options.store);
    this.canvas.className = 'zone-canvas';
    this.engine = new Engine({
      canvas: this.canvas,
      ...(options.level === undefined ? {} : { level: options.level }),
      lockLevel: options.lockLevel ?? false,
      ...(options.pace === undefined ? {} : { pace: options.pace }),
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
      onGuide: () => this.touchGuide(),
      onPrintClosed: () => this.closePrint(),
      onReopenPrint: () => this.reopenPrint(),
      onAgain: () => this.restart(),
      onCase: () => this.openCase(),
      onCaseClosed: () => this.leaveCase(),
      onTravel: (id) => void this.travel(id),
      onFps: () => this.toggleFps(),
      onNext: () => this.onNext?.(),
      onRub: () => this.sound.rub(),
      onDeveloped: () => this.onPaper?.developed(),
      onOwnFrame: (file) => void this.takeOwn(file),
      onOwnLater: () => this.postponeOwn(),
      onOwnAgain: () => this.askOwn(),
      onFrame: (id) => this.openFrame(id),
      onLetterRead: () => this.letterRead(),
      onLookAround: () => void this.sayGoodbye(),
      onSolved: (id, aside) => void this.solved(id, aside),
      onRiddleLater: () => this.postponeRiddle(),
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
    void this.recallOwn();
    this.newsTimer = window.setInterval(() => {
      if (this.waiting && !document.hidden) void this.askNews(false);
    }, NEWS_EVERY);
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
    if (fresh) {
      const { pixelRatio, pace } = this.engine.stats;
      const ceiling = pace > FULL_PACE ? '\nтелефон тримає 30' : '';
      this.hud.setFps(`${next.now} кадр/с\nнайменше ${next.lowest} · ×${pixelRatio}${ceiling}`);
    }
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
    const finds = this.finds;
    const location = this.stage = this.engine.enter((materials) => {
      const made = createLocation(materials);
      if (finds.length > 0 && !made.leave) throw new Error(`zone: у «${made.id}» нема куди покласти сліди`);
      made.leave?.(finds.map((find) => ({ find, picture: drawFind(find.id, this.content.praise) })));
      for (const { id } of this.secrets) if (this.progress.secrets.includes(id)) made.keep?.(id);
      return made;
    });
    this.asked = 0;
    this.boardLater = false;
    this.point = location.points.find((p) => p.id === this.progress.point) ?? location.points[0]!;
    this.eye = this.point.at;
    const facing = aim(this.eye, this.point.facing);
    // Перший кадр гри — листівка, а далі погляд одразу шукає дорогу.
    this.look = this.progress.met ? this.lookFrom(this.point) : createLook(facing.yaw, facing.pitch);
    this.gaze = null;
    this.walk = null;
    this.raised = 0;
    this.sendGuide(this.point, true);
    if (!this.known) this.awaitArrival();
    location.arrive?.(this.point.id);
    void this.hangFrames();
    void this.inviteGuests();
    this.awakening.clear();
    for (const { id } of location.targets) if (this.progress.memories.includes(id)) this.awakening.set(id, 1);
  }

  // ── Події ───────────────────────────────────────────────

  private listen(): void {
    const { signal } = this.listeners;
    const { host } = this;
    host.addEventListener('pointerdown', (event) => {
      this.sound.unlock();
      this.stir();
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
      // Тека зі справою й лист бувають довші за екран — їх гортають.
      if (!(event.target as Element).closest?.('.zone-case-folder, .zone-riddle-sheet, .zone-letter-sheet')) event.preventDefault();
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
        void this.source.flush();
        return;
      }
      // Код відкриває нову вкладку, а ця лишається зі старим прогресом: писати
      // його поверх нового не можна.
      if (savedText(this.store) !== this.written) {
        window.location.reload();
        return;
      }
      this.sound.unlock();
      this.run();
      void this.askNews(false);
    }, { signal });
    window.addEventListener('pagehide', () => void this.source.flush(), { signal });

    // iOS може забрати графіку в тла вкладки. Прогрес збережено, тож чисте
    // перезавантаження надійніше за спробу воскресити половину сцени.
    this.canvas.addEventListener('webglcontextlost', (event) => event.preventDefault(), { signal });
    this.canvas.addEventListener('webglcontextrestored', () => window.location.reload(), { signal });
  }

  private canLook(): boolean {
    // Поки місто оживає, роззиратись можна: заради цього кадр і робили.
    return this.mode === 'explore' || this.mode === 'camera' || this.mode === 'talk' || this.mode === 'closing' || this.mode === 'walk';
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
    this.lens = lensOn(this.width, this.height);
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
    // Лише тепер код довів куди слід: перезавантаження на титулі поведе туди ще раз.
    this.source.landed();
    // Минулого разу копія могла не доїхати: зв'язок зник, а вкладку закрили.
    this.source.keep(this.progress);
    const { met, briefed } = this.progress;
    if (met && this.known) {
      this.setMode('explore');
      return;
    }
    const lines = CASES[this.place.id].brief;
    this.location.guide.joy = 1;
    const feet = this.atFeet();
    this.location.guideTo(feet, false);
    this.gaze = this.lookAtGuide(feet);
    this.setMode('talk');
    await this.hud.talk((met ? lines : [...INTRO.greeting, ...STORY.opening, ...STORY.theft, ...lines, ...INTRO.rules, STORY.offer]).map((line) => withGuide(line, this.content.guideName)));
    const ride = met ? undefined : this.secrets.find(({ id }) => id === 'dyt-car');
    if (ride) {
      // Провідниця киває на авто, і погляд іде за нею: воно стоїть збоку від дороги.
      const { yaw, pitch } = aim(this.eye, ride.at);
      this.gaze = createLook(yaw, pitch - 0.16);
      await this.hud.talk([STORY.ride]);
    }
    this.sendGuide(this.point, false);
    this.gaze = this.lookFrom(this.point);
    this.save({ met: true, place: this.place.id, briefed: [...new Set([...briefed, this.place.id])], point: this.point.id });
    this.setMode('explore');
    if (!met) this.hud.hint(HINTS.look, 7);
  }

  /** До іншої справи. Старе місце звільняє пам'ять раніше, ніж нове її просить. */
  private async travel(id: string): Promise<void> {
    const to = [...PLACES, FINALE].find((place) => place.id === id);
    if ((this.mode !== 'explore' && this.mode !== 'case') || !to || to === this.place || !this.reachable(to)) return;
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
    this.setMode('walk');
    if (this.calm.matches) {
      void this.blink(to);
      return;
    }
    // Накат після пальця гасне з першим кроком: далі погляд веде лише гравчиня.
    this.look = stop(this.look);
    const path = pathOf(this.eye, to.at, this.point.via?.[id] ?? [...(to.via?.[this.point.id] ?? [])].reverse());
    this.sendGuide(to, false);
    this.gaze = null;
    this.walk = {
      from: this.eye,
      to,
      path,
      duration: walkSeconds(path.length),
      elapsed: 0,
      steps: 0,
    };
  }

  /** Для тих, кого захитує: перехід через темряву замість ходи. */
  private async blink(to: Viewpoint): Promise<void> {
    await this.hud.fade(true, 220);
    this.eye = to.at;
    this.sendGuide(to, true);
    this.arrive(to);
    await this.hud.fade(false, 260);
  }

  private arrive(to: Viewpoint): void {
    this.walk = null;
    this.point = to;
    this.save({ point: to.id });
    this.wheelWaits = this.place === FINALE && !this.progress.letter && to === this.location.points.at(-1) && !this.inView([to.facing]);
    if (!this.wheelWaits) this.location.arrive?.(to.id);
    this.setMode('explore');
  }

  private shoot(): void {
    if (this.mode !== 'camera') return;
    this.sound.shutter();
    this.hud.flashNow();
    const target = this.target();
    const framing = target ? this.framing(target) : 'off';
    if (!target || framing !== 'locked' || (target.kind !== 'clue' && target.kind !== 'artefact')) {
      const find = this.findInFrame();
      const secret = this.secretInFrame();
      if (find) this.keepFind(find);
      else if (secret) this.keepSecret(secret);
      else this.hud.hint(this.missed(framing), 6);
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
    this.onPaper = null;
    if (!memory) this.hud.card.evidence(finding.title, shot);
    // Проявник знайдено: від цього кадру папір оживає під пальцем.
    else if (this.place.id === DARKROOM_PLACE) this.hud.card.rubbing(memory.photo, memory.caption, UI.closePrint);
    else this.hud.card.memory(memory.photo, memory.caption, shot);
    this.refreshCase();
    this.setMode('print');
  }

  /** Чому кадр не пішов у справу. */
  private missed(framing: Framing): string {
    const { kind } = this.now;
    if (kind === 'done') return HINTS.rest;
    if (kind === 'target' || (kind === 'trace' && this.asked >= 3)) return EMPTY_SHOT[framing === 'far' ? 'far' : 'off'];
    return this.location.targets.some((target) => target.kind === 'artefact' && this.framing(target) === 'locked') ? STORY.gated : STORY.empty;
  }

  // ── Сюжет: сліди, загадки, дошка ────────────────────────

  private get plot(): PlotWords | null {
    return PLOTS[this.place.id] ?? null;
  }

  private get finds(): readonly Find[] {
    return FINDS_AT[this.place.id] ?? [];
  }

  private get secrets(): readonly Secret[] {
    return SECRETS_AT[this.place.id] ?? [];
  }

  /** Що зараз робити на цьому місці. */
  private get now(): Step {
    return stepAt(this.location.targets, this.plot, this.progress);
  }

  /** Слід чи візитка в рамці — хоч прилад про них і мовчить. */
  private findInFrame(): Find | null {
    return this.finds.find((find) => !this.progress.finds.includes(find.id) && this.framing(find) === 'locked') ?? null;
  }

  private secretInFrame(): Secret | null {
    return this.secrets.find((secret) => !this.progress.secrets.includes(secret.id) && this.framing(secret) === 'locked') ?? null;
  }

  /** Секрет нікуди не веде: знято, посміялись, і він лишається тут назавжди. */
  private keepSecret({ id }: Secret): void {
    const shot = this.engine.capture({ eye: this.eye, look: this.look, lens: this.lens, dim: 1 }, this.time, PHOTO_WIDTH);
    this.look = stop(this.look);
    this.save({ secrets: [...this.progress.secrets, id] });
    this.hud.clearHint();
    const { title, said } = SECRET_WORDS[id]!;
    this.hud.card.evidence(title, shot);
    this.onPaper = {
      developed: () => undefined,
      closed: () => {
        this.location.keep?.(id, () => this.sound.thunder());
        // Погляд не відводимо: щойно знята річ саме тепер і ворухнеться.
        this.setMode('talk');
        void this.hud.talk([...said, ...(this.progress.secrets.length === 1 ? FILM.first : []), ...(this.filmFull ? FILM.full : [])]).then(() => this.setMode('explore'));
      },
    };
    this.refreshCase();
    this.setMode('print');
  }

  private keepFind({ id, kind }: Find): void {
    const shot = this.engine.capture({ eye: this.eye, look: this.look, lens: this.lens, dim: 1 }, this.time, PHOTO_WIDTH);
    this.look = stop(this.look);
    this.save({ finds: [...this.progress.finds, id] });
    this.hud.clearHint();
    this.hud.card.memory(closeUp(id, this.content.praise), kind === 'card' ? STORY.card : FINDS[id]!.title, shot);
    this.onPaper = { developed: () => undefined, closed: () => void (kind === 'card' ? this.cardKept(id) : this.traceKept()) };
    this.refreshCase();
    this.setMode('print');
  }

  private async cardKept(id: string): Promise<void> {
    const cards = Object.keys(CARDS), found = cards.filter((card) => this.progress.finds.includes(card)).length, all = found === cards.length;
    await this.say([...CARDS[id]!, ...(found === 1 ? [STORY.firstCard] : []), ...(all ? STORY.allCards : [])]);
    if (all) this.showPaper('agent-badge', STORY.badge, () => this.setMode('explore'));
  }

  private async traceKept(): Promise<void> {
    await this.say(this.plot!.found);
    // Слід можна знайти й раніше за докази: тоді загадка почекає своєї черги.
    if (this.now.kind === 'riddle') this.openRiddle(this.riddleHere);
    // Слід без загадки сам відмикає прилад: погляд пливе туди, куди той веде.
    else if (this.plot!.riddle === null) this.gaze = this.lookFrom(this.point);
  }

  /** Провідниця розповідає, стоячи поруч, і гра йде далі. */
  private async say(lines: readonly string[]): Promise<void> {
    this.gaze = this.lookAtGuide();
    this.setMode('talk');
    await this.hud.talk(lines.map((line) => withPraise(line, this.content.praise)));
    this.setMode('explore');
  }

  /** Намальований папір на весь екран: бейдж, квиток. */
  private showPaper(id: string, caption: string, closed: () => void): void {
    this.hud.card.memory(closeUp(id, this.content.praise), caption, null);
    this.onPaper = { developed: () => undefined, closed };
    this.setMode('print');
  }

  private get riddleHere(): string {
    const { riddle } = this.plot!;
    if (riddle === null) throw new Error(`zone: у «${this.place.id}» загадки нема`);
    return riddle;
  }

  private openRiddle(id: string): void {
    if (this.mode !== 'explore') return;
    this.hud.clearHint();
    this.setMode('riddle');
    const riddle = RIDDLES[id]!;
    this.hud.riddle.open(id, riddle.kind === 'lock' ? { ...riddle, answer: this.content.date } : riddle.kind === 'atoms' ? { ...riddle, answer: this.content.atoms } : riddle, this.content);
  }

  private postponeRiddle(): void {
    if (this.mode !== 'riddle') return;
    if (this.now.kind === 'done') this.boardLater = true;
    this.setMode('explore');
    this.refreshCase();
  }

  private async solved(id: string, aside: string | null): Promise<void> {
    if (this.mode !== 'riddle') return;
    this.save({ solved: [...new Set([...this.progress.solved, id])] });
    this.refreshCase();
    this.sendGuide(this.point, false);
    const board = BOARDS.find((one) => one.id === id);
    await this.say([...(aside ? [aside] : []), ...(board?.solved ?? this.plot!.solved)]);
    if (id === CONFESSION.id) {
      this.showPaper('lab-last', STORY.lastFrame, () => void this.say(STORY.afterConfession));
      return;
    }
    const { board: next } = this;
    if (board && next) {
      await this.say([next.bare]);
      this.openRiddle(next.id);
      return;
    }
    // Прилад знов говорить: погляд пливе туди, куди він веде.
    this.gaze = this.lookFrom(this.point);
    if (board && this.waiting) this.hud.hint(WAITING.ended, 9);
  }

  private closePrint(): void {
    if (this.mode !== 'print') return;
    this.raised = 0;
    if (this.onPaper) {
      const { closed } = this.onPaper;
      this.onPaper = null;
      closed();
      return;
    }
    this.setMode('walk');
    const waking = [...this.awakening].some(([, life]) => life < 1);
    if (!waking) this.setMode('explore');
  }

  private reopenPrint(): void {
    const memory = this.lastMemory();
    if (this.mode !== 'explore' || !memory) return;
    this.showMemory(memory);
  }

  private showMemory({ photo, caption }: Memory): void {
    this.onPaper = null;
    this.hud.card.memory(photo, caption, null);
    this.setMode('print');
  }

  // ── Темна кімната ───────────────────────────────────────

  private get darkroom(): DarkroomStep | null {
    return darkroomStep(SUPPER, this.content.roll.map(({ id }) => id), this.progress);
  }

  private reachable(place: Place): boolean {
    return place === FINALE ? this.darkroom?.kind === 'finale' : isReachable(place, PLACES, this.progress, this.opened);
  }

  // ── Етапи дня ───────────────────────────────────────────

  /** Усе відкрите закрито, а день ще не скінчився. */
  private get waiting(): boolean {
    return this.opened < 3 && nextOpen(PLACES, this.progress, this.opened) === null;
  }

  /** Чи відкрили наступний етап — з пульта або кодом в іншій вкладці. */
  private async askNews(aloud: boolean): Promise<void> {
    if (this.opened === 3 || this.asking) return;
    this.asking = true;
    const say = (words: string) => { if (this.mode === 'explore') this.hud.hint(words, 7); };
    try {
      if (await this.source.stage() > this.opened) {
        const { stage } = await this.source.open();
        this.content = await this.source.content();
        this.opened = stage;
        if (this.stage) this.refreshCase();
        say(WAITING.opened);
      } else if (aloud) say(WAITING.notYet);
    } catch (error) {
      console.info('[zone] новин не дізнатись', error);
      if (aloud) say(WAITING.offline);
    } finally {
      this.asking = false;
    }
  }

  /** Кадр за кадром, тоді її власний; далі — площа. */
  private developNext(): void {
    if (this.mode !== 'explore' && this.mode !== 'print') return;
    this.hud.clearHint();
    const step = this.darkroom;
    if (step?.kind === 'own') this.askOwn();
    if (step?.kind !== 'develop') return;
    const { roll } = this.content;
    const at = roll.findIndex(({ id }) => id === step.id);
    const { photo, caption } = roll[at]!;
    this.hud.card.rubbing(photo, caption, at + 1 < roll.length ? DARKROOM.nextFrame : DARKROOM.toOwn);
    this.onPaper = {
      developed: () => {
        this.save({ developed: [...this.progress.developed, step.id] });
        this.refreshCase();
      },
      closed: () => this.developNext(),
    };
    this.setMode('print');
  }

  private askOwn(words?: string): void {
    this.onPaper = null;
    this.hud.card.askOwn(words);
    this.setMode('print');
  }

  private postponeOwn(): void {
    if (this.mode !== 'print') return;
    // Відкладати нема чого, якщо кадр уже є: передумала міняти.
    const first = !this.ownUrl && !this.progress.later;
    if (first) this.save({ later: true });
    this.setMode('explore');
    this.refreshCase();
    if (first) this.hud.hint(DARKROOM.laterSaid, 7);
  }

  private async takeOwn(file: File): Promise<void> {
    this.hud.card.busy(true, DARKROOM.preparing);
    let frame: Blob;
    try {
      frame = await prepareOwnFrame(file);
    } catch (error) {
      console.info('[zone] кадр не відкрився', error);
      this.askOwn(DARKROOM.broken);
      return;
    }
    if (!await saveOwnFrame(frame)) this.hud.warn(DARKROOM.notKept);
    this.setOwn(frame);
    const inFinale = this.place === FINALE;
    this.onPaper = {
      developed: () => {
        this.save({ developed: [...new Set([...this.progress.developed, OWN_FRAME])] });
        this.refreshCase();
        void this.hangFrames();
      },
      closed: () => {
        this.setMode('explore');
        if (!inFinale) void this.ownKept();
      },
    };
    this.hud.card.rubbing(this.ownUrl!, this.content.ownCaption, inFinale ? UI.closePrint : DARKROOM.square, true);
  }

  /** Останній доказ: портрет місяця, на якому обличчя нарешті видно. Хто портретів не бачив, їде на площу одразу. */
  private async ownKept(): Promise<void> {
    if (this.progress.finds.includes('dyt-portraits')) await this.say(DARKROOM.portrait);
    await this.travel(FINALE.id);
  }

  private setOwn(frame: Blob): void {
    if (this.ownUrl) URL.revokeObjectURL(this.ownUrl);
    this.ownUrl = URL.createObjectURL(frame);
  }

  /** Після перезавантаження: кадр лежить на диску; зник — місце знову чисте. */
  private async recallOwn(): Promise<void> {
    if (!this.progress.developed.includes(OWN_FRAME)) return;
    const frame = await loadOwnFrame();
    // Поки диск відповідав, вона могла вже зробити новий.
    if (this.ownUrl) return;
    if (frame) this.setOwn(frame);
    else this.save({ developed: this.progress.developed.filter((id) => id !== OWN_FRAME) });
    this.refreshCase();
    void this.hangFrames();
  }

  // ── Фінал ───────────────────────────────────────────────

  /** Усе, що вже проявлено, у порядку справ; null замість фото — її кадр ще попереду. */
  private album(): readonly { readonly id: string; readonly photo: string | null; readonly caption: string }[] {
    const { memories, developed } = this.progress;
    return [
      ...[...this.content.memories.values()].filter(({ id }) => memories.includes(id)),
      ...this.content.roll.filter(({ id }) => developed.includes(id)),
      { id: OWN_FRAME, photo: this.ownUrl, caption: this.ownUrl ? this.content.ownCaption : FINALE_WORDS.blank },
    ];
  }

  private async hangFrames(): Promise<void> {
    try {
      await this.stage?.hang?.(this.album());
    } catch (error) {
      // Папір лишається чистим, а торкнутись кадру все одно можна.
      console.error('[zone] кадр не повісився', error);
    }
  }

  private get filmFull(): boolean {
    return ALL_SECRETS.every(({ id }) => this.progress.secrets.includes(id));
  }

  private async inviteGuests(): Promise<void> {
    if (!this.filmFull) return;
    try {
      await this.stage?.gather?.();
    } catch (error) {
      // Без гостей площа така сама: лист і колесо чекають.
      console.error('[zone] гості не доїхали', error);
    }
  }

  private openFrame(id: string): void {
    if (this.mode !== 'explore') return;
    const frame = this.album().find((one) => one.id === id);
    if (!frame) return;
    if (frame.photo === null) this.askOwn();
    else this.showMemory({ ...frame, photo: frame.photo });
  }

  private async giveLetter(): Promise<void> {
    this.hud.clearHint();
    if (this.filmFull) {
      // Спершу гості: погляд на них, картка зі словами стає нижче.
      const { yaw, pitch } = aim(this.eye, { ...CROWD, y: 1.1 });
      this.gaze = createLook(yaw, pitch - 0.1);
      this.setMode('talk');
      await this.hud.talk(FINALE_WORDS.guests);
    }
    this.gaze = this.lookAtGuide();
    this.setMode('talk');
    await this.hud.talk([...FINALE_WORDS.truth, ...FINALE_WORDS.debt]);
    this.showPaper('fin-ticket', FINALE_WORDS.ticket, () => void this.readLetter());
  }

  private async readLetter(): Promise<void> {
    this.setMode('talk');
    await this.hud.talk(FINALE_WORDS.before);
    this.openLetter();
  }

  /** Останні слова, а за ними картка: провідниця справжня. */
  private async sayGoodbye(): Promise<void> {
    await this.say(FINALE_WORDS.farewell);
    this.showMemory(this.content.guidePhoto);
  }

  private openLetter(): void {
    this.hud.clearHint();
    this.setMode('letter');
    this.hud.openLetter(this.content.letter);
  }

  private letterRead(): void {
    if (this.mode !== 'letter') return;
    const first = !this.progress.letter;
    this.save({ letter: true });
    this.refreshCase();
    this.setMode(first ? 'closing' : 'explore');
    if (!first) return;
    const { yaw, pitch } = aim(this.eye, this.point.facing);
    this.gaze = createLook(yaw, pitch);
    this.hud.openClosing();
  }

  private async awakened(target: PhotoTarget): Promise<void> {
    this.sendGuide(this.point, false);
    this.setMode('talk');
    const { kind } = this.now;
    const board = target.kind === 'artefact' && this.board;
    await this.hud.talk([...this.finding(target.id).after, ...(kind === 'trace' ? this.plot!.quest : []), ...(board ? [board.bare] : [])]);
    this.setMode('explore');
    if (board) this.openRiddle(board.id);
    else if (kind === 'riddle') this.openRiddle(this.riddleHere);
    else if (this.waiting) this.hud.hint(WAITING.ended, 9);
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
    void clearOwnFrame().then(() => window.location.reload());
  }

  /** Чи тут уже були: тоді провідниця не зустрічає вдруге. */
  private get known(): boolean {
    const { briefed, memories } = this.progress;
    return briefed.includes(this.place.id) || this.place.targets.some((id) => memories.includes(id));
  }

  /** Нове місце: вона чекає віддалік, а з першими словами біжить під ноги. */
  private awaitArrival(): void {
    const next = this.route(this.point.id)?.next ?? this.location.points.find(({ id }) => this.point.links.includes(id));
    if (next) this.location.guideTo(next.at, true);
  }

  /** Поки справа триває, вона підказує. Коли все зроблено, її можна чухати. */
  private touchGuide(): void {
    if (this.mode !== 'explore') return;
    if (this.place === FINALE && this.progress.letter) {
      this.showMemory(this.content.guidePhoto);
      return;
    }
    if (this.now.kind !== 'done' || this.target() !== null) {
      this.hint(true);
      return;
    }
    this.idle = 0;
    this.location.guide.lie('belly');
    this.hud.hint(OFF_DUTY.belly[this.petted % OFF_DUTY.belly.length]!, 8);
    this.petted += 1;
  }

  /** Довго ніхто нічого не торкається: засинає. Дотик будить. */
  private stepSleep(dt: number): void {
    const { guide } = this.location;
    if (this.mode !== 'explore') {
      this.still = 0;
      return;
    }
    this.still += dt;
    if (!guide.asleep) {
      if (this.still < SLEEP_SECONDS) return;
      guide.lie('sleep');
      if (!guide.asleep) return;
      this.untilSnore = 1.2;
      this.hud.hint(OFF_DUTY.snore, 9);
    }
    this.untilSnore -= dt;
    if (this.untilSnore > 0) return;
    this.untilSnore = (Math.PI * 2) / SNORE_PACE;
    this.sound.snore();
  }

  private stir(): void {
    this.still = 0;
    if (!this.stage?.guide.asleep) return;
    this.stage.guide.rise();
    this.stage.guide.joy = 0.6;
    this.idle = 0;
    this.hud.hint(OFF_DUTY.awake[this.naps % OFF_DUTY.awake.length]!, 6);
    this.naps += 1;
  }

  /** `asked` — спитали самі; без цього провідниця лише повторює завдання, а не видає місце. */
  private hint(asked = false): void {
    if (this.mode !== 'explore' && this.mode !== 'camera') return;
    this.idle = 0;
    const step = this.now;
    if (step.kind === 'riddle') {
      if (asked) this.openRiddle(this.riddleHere);
      return;
    }
    if (step.kind === 'trace' && this.asked < 3) {
      const { quest, hints } = this.plot!;
      this.hud.hint(asked ? hints[this.asked]! : quest.at(-1)!, 9);
      if (asked) this.asked += 1;
      return;
    }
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
    this.source.keep(this.progress);
    const saved = saveProgress(this.store, this.progress);
    this.written = savedText(this.store);
    if (saved || this.warnedSave) return;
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
    const last = this.album().filter(({ photo }) => photo !== null).at(-1);
    return last && { ...last, photo: last.photo! };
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
  private lookAtGuide({ x, z } = this.guideAt(this.point)): LookState {
    const { yaw, pitch } = aim(this.eye, { x, y: 0.65, z });
    return createLook(yaw, pitch - 0.16);
  }

  /** Під самі ноги, на тій самій лінії погляду, що й звичне її місце. */
  private atFeet(): { readonly x: number; readonly z: number } {
    const { x, z } = this.guideAt(this.point);
    const near = Math.min(1, FEET / Math.hypot(x - this.eye.x, z - this.eye.z));
    return { x: this.eye.x + (x - this.eye.x) * near, z: this.eye.z + (z - this.eye.z) * near };
  }

  private guideAt(point: Viewpoint): { readonly x: number; readonly z: number } {
    if (point.post) return point.post;
    const next = this.route(point.id)?.next;
    return next ? guideSpot(point.at, next.at) : guideSpot(point.at, this.target()?.at ?? point.facing, 3.4, 1.5);
  }

  private sendGuide(point: Viewpoint, instant: boolean): void {
    this.location.guideTo(this.guideAt(point), instant);
  }

  /** Куди веде прилад. Про слід він мовчить, доки провідницю не спитали тричі. */
  private target(): PhotoTarget | Find | null {
    const step = this.now;
    if (step.kind === 'target') return this.location.targets.find(({ id }) => id === step.id)!;
    if (step.kind === 'trace' && this.asked >= 3) return this.finds.find(({ id }) => id === this.plot!.trace) ?? null;
    return null;
  }

  /** Крізь стіну фотоапарат не дістає, хоч би як близько було. */
  private reachOf({ reach, sees }: PhotoTarget | Find | Secret): number {
    return sees && !sees.includes(this.point.id) ? 0 : reach;
  }

  private framing(target: PhotoTarget | Find | Secret): Framing {
    const half = this.engine.lensHalfAngles(this.lens);
    const through = { ...this.look, pitch: this.look.pitch + half.lift };
    return frameTarget(through, this.eye, target.at, this.reachOf(target), half.horizontal, half.vertical);
  }

  private refreshCase(): void {
    this.hud.setFestive(this.location.targets.length === 0);
    const found = new Set(this.progress.memories);
    this.hud.setAlbum(this.lastMemory()?.photo ?? null);
    this.hud.setAgain(found.size > 0);
    const { plot } = this;
    const entries: CaseEntry[] = this.location.targets.map(({ id, kind }) => ({ kind, found: found.has(id) ? this.finding(id) : null }));
    const traced = plot !== null && this.progress.finds.includes(plot.trace);
    // Справу, закриту ще до появи сюжету, слід не розкриває: його просто нема в списку.
    if (plot && (traced || !isClosed(this.place, this.progress))) {
      const { title, note } = FINDS[plot.trace]!;
      entries.splice(-1, 0, { kind: 'trace', found: traced ? { title, note: withPraise(note, this.content.praise) } : null });
    }
    const cards = Object.keys(CARDS);
    const here = this.finds.some(({ id, kind }) => kind === 'card' && this.progress.finds.includes(id));
    this.hud.setCase(CASES[this.place.id].title, entries, plot && STORY.bet(cards.filter((id) => this.progress.finds.includes(id)).length, cards.length, here));
    this.hud.setFilm(FILM.count(this.progress.secrets.length, ALL_SECRETS.length), ALL_SECRETS.map(({ id, place }) => {
      const { title, rumour } = SECRET_WORDS[id]!, taken = this.progress.secrets.includes(id);
      return { id, place, taken, words: taken ? title : rumour };
    }));
    const places = this.reachable(FINALE) || this.place === FINALE ? [...PLACES, FINALE] : PLACES;
    this.hud.setPlaces(places.map((place) => ({
      id: place.id,
      name: CASES[place.id].place,
      state: place === this.place ? 'here' : !this.reachable(place) ? 'sealed' : place !== FINALE && isClosed(place, this.progress) ? 'closed' : 'open',
    })));
    const next = this.nextStep();
    this.onNext = next?.go ?? null;
    this.hud.setNext(next);
  }

  private get board(): (typeof BOARDS)[number] | null {
    return openBoard(BOARDS, PLACES, this.progress);
  }

  /** Велика кнопка: наступна справа, а як справ нема — темна кімната, площа й лист. */
  private nextStep(): { readonly small: string; readonly strong: string; readonly go: () => void } | null {
    if (this.place === FINALE) {
      return this.progress.letter ? { small: FINALE_WORDS.againSmall, strong: FINALE_WORDS.again, go: () => { if (this.mode === 'explore') this.openLetter(); } } : null;
    }
    if (this.now.kind === 'riddle') {
      const id = this.riddleHere;
      return { small: STORY.riddle, strong: RIDDLES[id]!.title, go: () => this.openRiddle(id) };
    }
    if (!isClosed(this.place, this.progress)) return null;
    const { board } = this;
    if (board && !(this.boardLater && !this.waiting)) return { ...(board.kind === 'board' ? { small: STORY.board, strong: STORY.openBoard } : { small: STORY.riddle, strong: board.title }), go: () => this.openRiddle(board.id) };
    const travel = (place: Place, small: string, strong: string) => ({ small, strong, go: () => void this.travel(place.id) });
    const step = this.darkroom;
    const next = nextOpen(PLACES, this.progress, this.opened, this.place);
    // Вечір закрито — ведемо до фіналу, хоч би що лишилось позаду.
    if (next && !step) return travel(next, CASE.next, CASES[next.id].place);
    if (this.waiting) return { small: WAITING.small, strong: WAITING.strong, go: () => void this.askNews(true) };
    if (step?.kind === 'finale') return travel(FINALE, DARKROOM.squareSmall, DARKROOM.square);
    if (this.place.id !== DARKROOM_PLACE) return travel(PLACES.find(({ id }) => id === DARKROOM_PLACE)!, DARKROOM.roomSmall, DARKROOM.room);
    const left = this.content.roll.filter(({ id }) => !this.progress.developed.includes(id)).length;
    return {
      ...(step?.kind === 'develop' ? { small: DARKROOM.left(left), strong: DARKROOM.develop } : { small: DARKROOM.ownSmall, strong: DARKROOM.own }),
      go: () => this.developNext(),
    };
  }

  // ── Кадр ────────────────────────────────────────────────

  private step(dt: number): void {
    if (!this.stage) return;
    this.time += dt;
    if (this.walk) this.stepWalk(this.walk, dt);
    if (this.pointers.size > 0) this.gaze = null;
    else if (this.gaze) {
      this.look = glance(this.look, this.gaze, dt);
      if (this.look === this.gaze) this.gaze = null;
    } else this.look = coast(this.look, dt);
    // На титулі погляд ледь дихає: кадр живий, хоч місто й завмерло.
    const view = this.mode === 'title' && !this.calm.matches
      ? { ...this.look, yaw: this.look.yaw + Math.sin(this.time * 0.16) * 0.05 }
      : this.look;

    this.stepAwakening(dt);
    this.location.update({ time: this.time, dt, eye: this.eye, yaw: this.look.yaw, life: this.awakening });

    const up = this.mode === 'camera' ? 1 : 0;
    this.raised += (up - this.raised) * (1 - Math.exp(-dt * 11));
    this.engine.render(
      { eye: this.eye, look: view, lens: this.mode === 'camera' ? this.lens : null, dim: this.raised },
      this.time,
    );
    // Музика повертається з артефактом; доказ додає лише кілька нот.
    const life = Math.max(0, ...this.location.targets.map((t) => (this.awakening.get(t.id) ?? 0) * (t.kind === 'artefact' ? 1 : 0.3)));
    this.sound.setLife(Math.max(life, this.location.glow?.() ?? 0, this.mode === 'camera' ? 0.85 : 0, this.mode === 'print' ? 0.55 : 0));
    this.sound.update(this.location.night);
    this.stepHud(dt);
    this.stepSleep(dt);
    // Лист — лише коли колесо вже розгорілось; після перезавантаження він теж дочекається.
    if (this.place === FINALE && this.mode === 'explore' && !this.progress.letter && this.location.glow?.() === 1) void this.giveLetter();
  }

  /** Іде лише тіло: погляд лишається там, куди його звернули. */
  private stepWalk(walk: Walk, dt: number): void {
    walk.elapsed += dt;
    const t = Math.min(1, walk.elapsed / walk.duration);
    const eased = t * t * (3 - 2 * t);
    const { from, to } = walk;
    const { x, z } = along(walk.path, eased);
    const pace = walk.elapsed * Math.PI * 1.9;
    const settle = Math.sin(t * Math.PI);
    this.eye = {
      x: x + Math.sin(pace) * 0.018 * settle,
      y: from.y + (to.at.y - from.y) * eased + Math.abs(Math.sin(pace)) * EYE_STEP * settle - EYE_STEP * 0.5 * settle,
      z,
    };
    const steps = Math.floor(pace / Math.PI);
    if (steps > walk.steps) {
      walk.steps = steps;
      this.sound.step();
    }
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
    if (this.wheelWaits && this.mode === 'explore' && this.inView([this.point.facing])) {
      this.wheelWaits = false;
      this.location.arrive?.(this.point.id);
    }
    this.hud.setEdge(searching ? reading.edge : this.aside());
    if (searching) {
      this.untilTick -= dt * reading.ticksPerSecond;
      if (this.untilTick <= 0) {
        // Лічильник клацає нерівно — інакше це метроном.
        this.untilTick = 0.35 + this.rng() * 1.3;
        this.sound.tick(reading.strength);
        this.hud.tick();
      }
    }
    if (this.mode === 'camera') this.hud.setLens(this.lens, this.findInFrame() || this.secretInFrame() ? 'locked' : target ? this.framing(target) : 'off');
    if (this.mode === 'explore') this.placeHotspots();
    if (this.mode === 'explore' || this.mode === 'camera') {
      this.idle += dt;
      if (this.idle > IDLE_SECONDS && !this.location.guide.asleep && this.now.kind !== 'done') this.hint();
    }
  }

  /** Чи є на екрані хоч щось із цього; висота не важить. */
  private inView(spots: readonly Viewpoint['facing'][]): boolean {
    return spots.some((spot) => {
      const at = this.engine.project(spot);
      return at !== null && at.x > 0 && at.x < this.width;
    });
  }

  /** Кадри на мотузці чи колесо лишились збоку: доки їх не видно, стрілка кличе повернутись. */
  private aside(): Reading['edge'] {
    if (this.mode !== 'explore') return null;
    const frames = (this.location.framesAt?.(this.point.id) ?? []).flatMap(({ corners }) => corners);
    const missed = this.wheelWaits || (frames.length > 0 && !this.inView(frames));
    return missed ? readDosimeter(this.look, this.eye, this.point.facing, 1).edge : null;
  }

  private placeHotspots(): void {
    const open = this.location.points.filter((p) => this.point.links.includes(p.id));
    this.hud.setHotspots(open.flatMap((p) => {
      const at = this.engine.project({ x: p.at.x, y: 0.02, z: p.at.z });
      if (!at || at.x < -60 || at.x > this.width + 60) return [];
      const distance = Math.hypot(p.at.x - this.eye.x, p.at.z - this.eye.z);
      return [{ id: p.id, label: p.label, x: at.x, y: at.y, scale: Math.min(1.25, Math.max(0.5, 13 / distance)) }];
    }), this.width);
    this.hud.setFrames((this.location.framesAt?.(this.point.id) ?? []).flatMap(({ id, corners }) => {
      const [a, b] = corners.map((corner) => this.engine.project(corner));
      const words = this.album().find((frame) => frame.id === id);
      if (!a || !b || !words) return [];
      return [{ id, label: FINALE_WORDS.frame(words.caption), x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) }];
    }));
    const guide = this.guideAt(this.point);
    const at = this.engine.project({ x: guide.x, y: 0.5, z: guide.z });
    const distance = Math.hypot(guide.x - this.eye.x, guide.z - this.eye.z);
    this.hud.setGuideSpot(at ? { x: at.x, y: at.y, size: Math.max(56, (1.15 / distance) * this.height * 0.77) } : null);
  }

  dispose(): void {
    window.clearInterval(this.newsTimer);
    cancelAnimationFrame(this.raf);
    this.listeners.abort();
    this.observer.disconnect();
    this.sound.suspend();
    this.engine.dispose();
    this.hud.root.remove();
    this.canvas.remove();
  }
}
