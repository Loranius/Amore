// Пульт власника: етапи, коди, фото, підписи й лист. Пускає лише його
// перепустка з `#k=…`; сервер звіряє її на кожну дію.
import '@fontsource-variable/onest';
import '@fontsource-variable/sofia-sans-extra-condensed';
import '../ui/tokens.css';
import './pult.css';
import { prepareOwnFrame } from '../content/ownFrame';
import { linkOf } from '../content/pass';
import { Refused, send } from '../content/server';
import { CAPTION_ONLY, isKey, LIMITS, passOf, type Desk, type SentFrame, type Stage, type ZoneLetter } from '../content/vault';
import { browserStore } from '../core/save';
import { button, element, relabel } from '../ui/dom';
import { CAPTION_FITS, missing, paragraphs, SLOTS, STAGES, whereabouts, type Slot } from './desk';
import { drawQr } from './qr';

const OWNER_KEY = 'zone:owner:v1';
const TYPING = 1200;
const UPLOAD_TIMEOUT = 90000;
const UKRAINIAN = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

const text = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, words: string): HTMLElementTagNameMap[K] => {
  const node = element(tag, className);
  node.textContent = words;
  return node;
};

class Unreadable extends Error {}

const whatFailed = (error: unknown): string => {
  console.error('[пульт]', error);
  if (error instanceof Unreadable) return 'Це фото не відкрилось, спробуй інше';
  return error instanceof Refused ? 'Сховище не прийняло' : 'Не доїхало, спробуй ще раз';
};

function ownerKey(): string | null {
  const store = browserStore();
  const link = linkOf(window.location.hash);
  try {
    if (link) store?.setItem(OWNER_KEY, link.key);
    const saved = link?.key ?? store?.getItem(OWNER_KEY);
    return isKey(saved) ? saved : null;
  } catch {
    return link?.key ?? null;
  }
}

class Pult {
  private readonly ready = element('section', 'pult-ready');
  private readonly stages = element('section', '');
  private readonly progress = element('section', '');
  private readonly sheet = element('dialog', 'pult-qr');

  constructor(host: HTMLElement, private readonly key: string, private desk: Desk) {
    const letter = this.letterForm();
    const photos = element('section', '');
    photos.append(text('h2', '', 'Фото й підписи'), text('p', 'pult-note', 'Обрізається під 4:5, лице тримай ближче до середини. Зберігається само.'));
    for (const { stage, name } of STAGES) {
      photos.append(text('h3', '', name), ...SLOTS.filter((slot) => slot.stage === stage).map((slot) => this.slot(slot)));
    }
    const play = element('a', 'pult-link');
    play.href = this.page(`o=${key}`);
    play.textContent = 'Пройти гру самому';
    const self = element('section', '');
    const check = element('a', 'pult-link');
    check.href = new URL('zone.html?check', window.location.href).href;
    check.textContent = 'Перевірити телефон';
    const links = element('div', 'pult-row');
    links.append(play, check);
    self.append(links, text('p', 'pult-note', 'Пройти можна всю гру одразу, а твій прогрес у сховище не йде. Перевірка міряє швидкість у кожному місці на цьому телефоні.'));
    host.replaceChildren(text('h1', '', 'Пульт'), this.ready, this.stages, this.progress, photos, letter, self, this.sheet);
    this.sheet.addEventListener('click', (event) => { if (event.target === this.sheet) this.sheet.close(); });
    this.refresh();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.reload(); });
  }

  private page(hash: string): string {
    return new URL(`zone.html#${hash}`, window.location.href).href;
  }

  private act(action: string, more: Record<string, unknown> = {}): Promise<unknown> {
    return send({ action, keys: [this.key], ...more });
  }

  private change(part: Partial<Desk>): void {
    this.desk = { ...this.desk, ...part };
    this.refresh();
  }

  private changeFrame(id: string, part: Partial<SentFrame>): void {
    this.change({ frames: this.desk.frames.map((frame) => (frame.id === id ? { ...frame, ...part } : frame)) });
  }

  /** Лише те, що міняється без нас: поля, у яких пишуть, не чіпаємо. */
  private async reload(): Promise<void> {
    try {
      const { stage, progress, progressAt } = (await this.act('desk')) as Desk;
      this.change({ stage, progress, progressAt });
    } catch (error) {
      this.progress.append(text('p', 'pult-bad', whatFailed(error)));
    }
  }

  private refresh(): void {
    const left = missing(this.desk);
    this.ready.replaceChildren(text('h2', '', left.length ? 'До готовності лишилось' : 'Усе готово'));
    if (left.length) {
      const list = element('ul', '');
      list.append(...left.map((words) => text('li', '', words)));
      this.ready.append(list);
    }
    this.drawStages();
    this.drawProgress();
  }

  // ── Етапи ───────────────────────────────────────────────

  private drawStages(): void {
    const rows = STAGES.map(({ stage, name, pass }) => {
      const row = element('div', 'pult-stage');
      const open = this.desk.stage >= stage;
      const words = element('div', '');
      words.append(text('strong', '', name), text('small', '', open ? 'відкрито без коду' : 'чекає на код'));
      const go = button(open ? '' : 'is-main', open ? `${name}: уже відкрито` : `Відкрити: ${name}`, open ? 'Відкрито' : 'Відкрити', () => void this.setStage(stage, go));
      go.disabled = open;
      row.append(words, button('', `Код: ${name}`, 'QR', () => void this.showQr(stage, name, pass)), go);
      return row;
    });
    const shut = button('', 'Зачинити етапи, відкриті без коду', 'Зачинити відкрите без коду', () => void this.setStage(0, shut));
    shut.hidden = this.desk.stage === 0;
    this.stages.replaceChildren(
      text('h2', '', 'Етапи'), ...rows, shut,
      text('p', 'pult-note', 'Код відкриває свій етап і всі попередні. «Відкрити» робить те саме без коду, якщо гру на тому телефоні вже хоч раз відкрито за посиланням: гра помітить сама за пів хвилини.'),
    );
  }

  private async setStage(stage: Stage, from: HTMLButtonElement): Promise<void> {
    from.disabled = true;
    try {
      await this.act('set-stage', { stage });
      this.change({ stage });
    } catch (error) {
      from.disabled = false;
      this.stages.append(text('p', 'pult-bad', whatFailed(error)));
    }
  }

  private async showQr(stage: Stage, name: string, pass: (typeof STAGES)[number]['pass']): Promise<void> {
    const link = this.page(`k=${await passOf(this.key, pass)}`);
    const canvas = drawQr(link);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Код: ${name}`);
    const copy = button('', 'Скопіювати посилання', 'Скопіювати посилання', () => {
      navigator.clipboard.writeText(link).then(() => relabel(copy, 'Скопійовано'), () => relabel(copy, 'Не вийшло скопіювати'));
    });
    const save = element('a', 'pult-link');
    save.textContent = 'Зберегти картинку';
    save.download = `kod-${stage}.png`;
    save.href = canvas.toDataURL('image/png');
    this.sheet.replaceChildren(text('h2', '', `${stage}. ${name}`), canvas, save, copy, button('', 'Закрити', 'Закрити', () => this.sheet.close()));
    this.sheet.showModal();
  }

  // ── Прогрес ─────────────────────────────────────────────

  private drawProgress(): void {
    const at = whereabouts(this.desk.progress);
    this.progress.replaceChildren(text('h2', '', 'Прогрес'));
    if (!at) {
      this.progress.append(text('p', '', 'Гру ще не починали.'));
    } else {
      this.progress.append(
        text('p', '', `Зараз: ${at.place}. Справ закрито: ${at.closed} з ${at.of}.${at.letter ? ' Лист прочитано.' : ''}`),
        text('p', 'pult-note', this.desk.progressAt ? `Останній крок: ${UKRAINIAN.format(new Date(this.desk.progressAt))}` : ''),
      );
    }
    const row = element('div', 'pult-row');
    row.append(button('', 'Оновити прогрес', 'Оновити', () => void this.reload()));
    if (at) {
      row.append(button('is-danger', 'Стерти прогрес', 'Стерти прогрес', () => {
        if (window.confirm('Стерти прогрес у сховищі? На телефоні, де вже грали, він лишиться.')) void this.forget();
      }));
    }
    this.progress.append(row);
  }

  private async forget(): Promise<void> {
    try {
      await this.act('forget');
      this.change({ progress: null, progressAt: null });
    } catch (error) {
      this.progress.append(text('p', 'pult-bad', whatFailed(error)));
    }
  }

  // ── Фото й слова ────────────────────────────────────────

  private slot({ id, title, where }: Slot): HTMLElement {
    const frame = this.desk.frames.find((one) => one.id === id)!;
    const box = element('article', 'pult-slot');
    const words = element('div', '');
    words.append(text('strong', '', title), text('small', '', where));
    const status = text('p', 'pult-status', '');
    status.setAttribute('role', 'status');
    const caption = element('textarea', '');
    caption.rows = 2;
    caption.maxLength = CAPTION_FITS;
    caption.placeholder = 'Підпис';
    caption.setAttribute('aria-label', `Підпис: ${title}`);
    caption.value = frame.caption;
    this.autosave([caption], status, async () => {
      const value = caption.value.trim();
      await this.act('caption', { id, caption: value });
      this.changeFrame(id, { caption: value });
    });
    words.append(caption, status);
    if (!CAPTION_ONLY.includes(id)) box.append(this.photo(id, title, frame, status));
    box.append(words);
    return box;
  }

  private photo(id: string, title: string, { url }: SentFrame, status: HTMLElement): HTMLElement {
    const box = element('div', 'pult-photo');
    const pick = element('label', '');
    const input = element('input', '');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('aria-label', `Фото: ${title}`);
    const word = text('span', '', '');
    const drop = button('', `Прибрати фото: ${title}`, 'Прибрати', () => {
      if (window.confirm(`Прибрати фото «${title}»?`)) void work('Прибираю…', async () => { await this.act('drop-photo', { id }); return null; });
    });
    const show = (address: string | null) => {
      pick.style.backgroundImage = address ? `url("${address}")` : '';
      word.textContent = address ? 'Замінити' : 'Додати фото';
      drop.hidden = !address;
    };
    const work = async (doing: string, job: () => Promise<SentFrame | null>) => {
      box.inert = true;
      status.className = 'pult-status';
      status.textContent = doing;
      try {
        const sent = await job();
        this.changeFrame(id, { path: sent?.path ?? null, url: sent?.url ?? null });
        show(sent?.url ?? null);
        status.textContent = sent ? 'Фото збережено' : 'Фото прибрано';
      } catch (error) {
        status.className = 'pult-status pult-bad';
        status.textContent = whatFailed(error);
      } finally {
        box.inert = false;
      }
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      void work('Завантажую…', async () => {
        const photo = await prepareOwnFrame(file).catch((cause: unknown) => { throw new Unreadable('фото не читається', { cause }); });
        return send<SentFrame>(photo, { headers: { 'content-type': photo.type, 'x-zone-key': this.key, 'x-zone-frame': id }, timeout: UPLOAD_TIMEOUT });
      });
    });
    pick.append(input, word);
    box.append(pick, drop);
    show(url);
    return box;
  }

  private letterForm(): HTMLElement {
    const { letter } = this.desk;
    const form = element('section', 'pult-letter');
    const field = (label: string, value: string, rows: number, limit: number) => {
      const wrap = element('label', '');
      const input = element('textarea', '');
      input.rows = rows;
      input.maxLength = limit;
      input.value = value;
      wrap.append(text('span', '', label), input);
      form.append(wrap);
      return input;
    };
    form.append(text('h2', '', 'Лист'), text('p', 'pult-note', 'Порожній рядок починає новий абзац.'));
    const greeting = field('Звертання', letter?.greeting ?? '', 1, LIMITS.short);
    const body = field('Лист', letter?.lines.join('\n\n') ?? '', 12, LIMITS.line * 4);
    const sign = field('Підпис', letter?.sign ?? '', 1, LIMITS.short);
    form.append(text('h2', '', 'Формула парфуму'));
    const name = field('Назва', letter?.formula.name ?? '', 1, LIMITS.short);
    const top = field('Верхні ноти: з чого почалось', letter?.formula.top ?? '', 2, LIMITS.short);
    const heart = field('Серце: що зараз', letter?.formula.heart ?? '', 2, LIMITS.short);
    const base = field('База: що лишається', letter?.formula.base ?? '', 2, LIMITS.short);
    const status = text('p', 'pult-status', '');
    status.setAttribute('role', 'status');
    form.append(status);
    this.autosave([greeting, body, sign, name, top, heart, base], status, async () => {
      const value: ZoneLetter = {
        greeting: greeting.value.trim(), lines: paragraphs(body.value), sign: sign.value.trim(),
        formula: { name: name.value.trim(), top: top.value.trim(), heart: heart.value.trim(), base: base.value.trim() },
      };
      await this.act('letter', { letter: value });
      this.change({ letter: value });
    });
    return form;
  }

  /** Пише сама, коли друк ущух. Запити йдуть по одному: інакше старий міг би приїхати останнім. */
  private autosave(fields: readonly HTMLTextAreaElement[], status: HTMLElement, save: () => Promise<void>): void {
    let timer = 0;
    let dirty = false;
    let busy = false;
    const run = async () => {
      window.clearTimeout(timer);
      if (busy || !dirty) return;
      busy = true;
      dirty = false;
      status.className = 'pult-status';
      status.textContent = 'Зберігаю…';
      try {
        await save();
        status.textContent = 'Збережено';
      } catch (error) {
        dirty = true;
        status.className = 'pult-status pult-bad';
        status.replaceChildren(whatFailed(error), button('', 'Зберегти ще раз', 'Ще раз', () => void run()));
        busy = false;
        return;
      }
      busy = false;
      if (dirty) void run();
    };
    for (const field of fields) {
      field.addEventListener('input', () => {
        dirty = true;
        status.className = 'pult-status';
        status.textContent = 'Пишеш…';
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void run(), TYPING);
      });
      field.addEventListener('change', () => void run());
    }
    window.addEventListener('beforeunload', (event) => { if (dirty || busy) event.preventDefault(); });
  }
}

async function boot(): Promise<void> {
  const host = document.getElementById('pult');
  if (!host) throw new Error('пульт: нема #pult');
  const say = (words: string, retry = false) => {
    host.replaceChildren(text('p', 'pult-door', words));
    if (retry) host.append(button('is-main', 'Спробувати ще раз', 'Спробувати ще раз', () => window.location.reload()));
  };
  window.addEventListener('hashchange', () => window.location.reload());
  const key = ownerKey();
  if (!key) return say('Сюди лише за посиланням.');
  say('Відмикаю…');
  try {
    new Pult(host, key, await send<Desk>({ action: 'desk', keys: [key] }));
  } catch (error) {
    if (error instanceof Refused && error.status === 401) return say('Це посилання не від пульта.');
    console.error('[пульт]', error);
    say('Не довантажилось. Перевір інтернет.', true);
  }
}

void boot();
