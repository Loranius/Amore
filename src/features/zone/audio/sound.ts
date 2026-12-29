// Увесь звук синтезується тут: жодного файлу, жодної чужої ліцензії.
// Safari дає звук лише після дотику, тож контекст народжується в `unlock`.
import { between, createRng } from '../core/rng';
import { buildScore, SCORE_BEATS, TEMPO } from './score';

const LOOKAHEAD = 0.35;
const SECONDS_PER_BEAT = 60 / TEMPO;

export class Sound {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private still: GainNode | null = null;
  private living: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly rng = createRng(31);
  private readonly score = buildScore();
  private nextEvent = 0;
  private loopStart = 0;
  private nextBird = 0;
  private life = 0;
  private nextRub = 0;

  constructor(private enabled: boolean) {}

  /** Викликати просто в обробнику дотику. */
  unlock(): void {
    if (!this.context) {
      const Context = window.AudioContext as typeof AudioContext | undefined;
      if (!Context) return;
      this.build(new Context());
    }
    if (this.context && this.context.state !== 'running') {
      // Відмова тут не поломка: гра зрозуміла й без звуку, а наступний дотик спробує знову.
      this.context.resume().catch((error: unknown) => console.info('[zone] звук чекає на дотик', error));
    }
  }

  private build(context: AudioContext): void {
    this.context = context;
    const master = context.createGain();
    master.gain.value = this.enabled ? 1 : 0;
    const limiter = context.createDynamicsCompressor();
    master.connect(limiter).connect(context.destination);
    this.master = master;

    const noise = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const samples = noise.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < samples.length; i += 1) {
      brown = (brown + 0.04 * (this.rng() * 2 - 1)) / 1.02;
      samples[i] = brown * 3.2;
    }
    // Стик петлі без клацання.
    const seam = Math.floor(context.sampleRate * 0.2);
    for (let i = 0; i < seam; i += 1) {
      const t = i / seam;
      samples[samples.length - seam + i] = samples[samples.length - seam + i]! * (1 - t) + samples[i]! * t;
    }
    this.noise = noise;

    this.still = context.createGain();
    this.still.gain.value = 1;
    this.still.connect(master);
    this.living = context.createGain();
    this.living.gain.value = 0;
    this.living.connect(master);

    // ── Тиша: вітер порожньою площею й далекий гул. ──
    const wind = context.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 340;
    band.Q.value = 0.7;
    const windGain = context.createGain();
    windGain.gain.value = 0.10;
    const gust = context.createOscillator();
    gust.frequency.value = 0.09;
    const gustDepth = context.createGain();
    gustDepth.gain.value = 170;
    gust.connect(gustDepth).connect(band.frequency);
    wind.connect(band).connect(windGain).connect(this.still);
    wind.start();
    gust.start();
    for (const [frequency, level] of [[65.4, 0.022], [98.2, 0.014]] as const) {
      const hum = context.createOscillator();
      hum.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.value = level;
      hum.connect(gain).connect(this.still);
      hum.start();
    }
    this.loopStart = context.currentTime + 0.1;
    this.nextBird = context.currentTime + 0.2;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.context && this.master) {
      this.master.gain.setTargetAtTime(enabled ? 1 : 0, this.context.currentTime, 0.06);
    }
  }

  /** Скільки живого світу чути: у видошукачі він ледь ближче, ніж насправді є. */
  setLife(life: number): void {
    if (!this.context || !this.living || !this.still || Math.abs(life - this.life) < 0.004) return;
    this.life = life;
    const now = this.context.currentTime;
    this.living.gain.setTargetAtTime(life, now, 0.25);
    this.still.gain.setTargetAtTime(1 - life * 0.75, now, 0.25);
  }

  update(night = false): void {
    const { context } = this;
    if (!context || context.state !== 'running' || !this.enabled) return;
    const horizon = context.currentTime + LOOKAHEAD;
    // Після сну вкладки не наздоганяємо пропущене — починаємо такт заново.
    if (this.loopStart + SCORE_BEATS * SECONDS_PER_BEAT < context.currentTime - 1) {
      this.loopStart = context.currentTime + 0.1;
      this.nextEvent = 0;
    }
    for (;;) {
      const event = this.score[this.nextEvent];
      if (!event) {
        this.nextEvent = 0;
        this.loopStart += SCORE_BEATS * SECONDS_PER_BEAT;
        continue;
      }
      const at = this.loopStart + event.beat * SECONDS_PER_BEAT;
      if (at > horizon) break;
      if (this.life > 0.02 && at > context.currentTime - 0.05) this.bell(event.midi, at, event.velocity * 0.11);
      this.nextEvent += 1;
    }
    if (this.nextBird < horizon) {
      if (this.life > 0.02) this[night ? 'cricket' : 'bird'](Math.max(this.nextBird, context.currentTime));
      this.nextBird = Math.max(this.nextBird, context.currentTime) + between(this.rng, 0.5, 2.6);
    }
  }

  private bell(midi: number, at: number, level: number): void {
    const { context, living } = this;
    if (!context || !living) return;
    const base = 440 * 2 ** ((midi - 69) / 12);
    for (const [ratio, share, length] of [[1, 1, 1.5], [2, 0.22, 0.7], [4.02, 0.16, 0.28]] as const) {
      const tone = context.createOscillator();
      tone.frequency.value = base * ratio;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(level * share, at + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      tone.connect(gain).connect(living);
      tone.start(at);
      tone.stop(at + length + 0.02);
    }
  }

  private bird(at: number): void {
    const { context, living } = this;
    if (!context || !living) return;
    const notes = 2 + Math.floor(this.rng() * 4);
    const base = between(this.rng, 2500, 3900);
    for (let i = 0; i < notes; i += 1) {
      const start = at + i * between(this.rng, 0.07, 0.13);
      const tone = context.createOscillator();
      tone.frequency.setValueAtTime(base * between(this.rng, 0.9, 1.1), start);
      tone.frequency.exponentialRampToValueAtTime(base * between(this.rng, 1.12, 1.4), start + 0.05);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.018, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.075);
      tone.connect(gain).connect(living);
      tone.start(start);
      tone.stop(start + 0.09);
    }
  }

  /** Цвіркун: рівні сухі трелі на одній ноті, далеко внизу під вікном. */
  private cricket(at: number): void {
    const { context, living } = this;
    if (!context || !living) return;
    const pitch = between(this.rng, 4100, 4500);
    for (let i = 0; i < 3; i += 1) {
      const start = at + i * 0.055;
      const tone = context.createOscillator();
      tone.frequency.value = pitch;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.007, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.042);
      tone.connect(gain).connect(living);
      tone.start(start);
      tone.stop(start + 0.05);
    }
  }

  /** Клацання дозиметра. */
  tick(strength: number): void {
    this.click(1700 + strength * 900, 0.026, 0.16 + strength * 0.16);
  }

  shutter(): void {
    this.click(900, 0.05, 0.5);
    this.click(2300, 0.03, 0.4, 0.075);
    this.click(500, 0.09, 0.3, 0.09);
  }

  /** Палець шурхотить вологим папером; частіше за це вухо не розрізняє. */
  rub(): void {
    if (!this.context || this.context.currentTime < this.nextRub) return;
    this.nextRub = this.context.currentTime + 0.09;
    this.click(between(this.rng, 620, 980), 0.13, 0.05);
  }

  /** Близька гроза: сухий тріск, а за ним довгий низький гуркіт. */
  thunder(): void {
    this.click(1500, 0.14, 0.2);
    this.click(620, 0.4, 0.3, 0.05);
    this.click(110, 2.6, 0.95, 0.12);
    this.click(62, 3.4, 1.5, 0.35);
  }

  /** Хропіння: низький рокіт на вдиху й легке «пф» на видиху. */
  snore(): void {
    for (let i = 0; i < 9; i += 1) this.click(105 + i * 5, 0.11, 0.1 + i * 0.012, i * 0.1);
    this.click(900, 0.4, 0.035, 1.75);
  }

  step(): void {
    this.click(210, 0.09, 0.22);
  }

  private click(frequency: number, length: number, level: number, delay = 0): void {
    const { context, master, noise } = this;
    if (!context || !master || !noise || context.state !== 'running') return;
    const at = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 1.6;
    const gain = context.createGain();
    // Коричневий шум тихий угорі — підсилюємо, що вирізали.
    gain.gain.setValueAtTime(level * (frequency / 210), at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(master);
    source.start(at, this.rng() * 3);
    source.stop(at + length + 0.01);
  }

  suspend(): void {
    this.context?.suspend().catch((error: unknown) => console.info('[zone] звук не призупинився', error));
  }
}
