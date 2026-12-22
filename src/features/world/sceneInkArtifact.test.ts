import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const THEME_CSS = readFileSync(
  fileURLToPath(new URL('./worldTheme.css', import.meta.url)),
  'utf8',
);
const ARTIFACT_CSS = readFileSync(
  fileURLToPath(new URL('./artifactThemes.css', import.meta.url)),
  'utf8',
);
const WORLD_TSX = readFileSync(
  fileURLToPath(new URL('./ArtifactWorld.tsx', import.meta.url)),
  'utf8',
);

/** Той самий CSS без коментарів: вони цитують саме ту ваду, що перевіряється. */
const strip = (css: string) =>
  css.replace(/\/\*[\s\S]*?\*\//g, (b) => b.replace(/[^\n]/g, ' '));
const CODE = strip(THEME_CSS);
const ARTIFACT = strip(ARTIFACT_CSS);

/** Тіло блоку від селектора до `\n}` на початку рядка. */
function rule(css: string, selector: string): string {
  const at = css.indexOf(selector);
  expect(at, `блоку ${selector} немає`).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('\n}', at));
}

describe('чорнило сцени йде за артефактом, а не лише за темою', () => {
  it('обраний артефакт оголошений на корені', () => {
    /*
     * Текст шапки (`.home-*`) лежить у `.home`, а `data-artifact-world`
     * стоїть на `.artifact-world`. Це СУСІДИ, не предок і нащадок, тож
     * атрибут на самому світі до тексту не дістає. Саме тому артефакт
     * дублюється на `<html>`, поруч із `data-theme`.
     */
    expect(WORLD_TSX).toContain("root.setAttribute('data-artifact', artifact)");
    expect(WORLD_TSX).toContain("root.removeAttribute('data-artifact')");
  });

  it('чорнило дерева стоїть під КОМПАУНДНИМ селектором', () => {
    /*
     * `data-theme` і `data-artifact` — обидва на `<html>`. Селектор із
     * пробілом («нащадок») не збігся б ніколи й мовчки: CSS не дає
     * помилки, правило просто не діє. Цю пастку в проєкті вже ловили
     * (`rootAttributeSelectors.test.ts`), і вона коштувала прозорого
     * дока на семи маршрутах.
     */
    expect(ARTIFACT).toContain("html[data-theme='light'][data-artifact='tree']");
    expect(ARTIFACT).not.toMatch(/\[data-theme='[a-z]+'\]\s+\[data-artifact/);
  });

  it('дерево бере денне чорнило в ОБОХ темах', () => {
    /*
     * Виміряно на живому екрані, 412×915@2, тема dark, світ «Дерево»:
     * `.home-title` 15.16 → 1.52, лічильник 9.54 → 1.35, підпис
     * 11.11 → 1.59, привітання 17.36 → 3.41. Заголовок і число були
     * фактично невидимі.
     *
     * Причина: небо дерева денне ЗАВЖДИ, а чорнило йшло за темою. У
     * світлій темі вони збігались випадково — саме тому вада ховалась.
     *
     * Тепер обидві теми дерева несуть денне чорнило ЯВНО. Успадкувати
     * його з темного блоку в світлий було б можливо (специфічність це
     * дозволяє), але мовчазне успадкування між темами одного світу —
     * рівно та пастка, через яку вада й з'явилась.
     */
    for (const selector of [
      "html[data-artifact='tree'] {",
      "html[data-theme='light'][data-artifact='tree'] {",
    ]) {
      const body = rule(ARTIFACT, selector);
      expect(body, selector).toContain('--scene-ink: #22364a');
      expect(body, selector).toContain('--scene-ink-muted: #334759');
      /*
       * Акцент — ЗЕЛЕНИЙ. До теми світів тут стояло чорнило кристала, і
       * над деревом число днів лишалось рожевим (`#8e2145`) на світлій
       * темі й фіолетовим (`#5c3390`) на темній — виміряно на живому
       * екрані. 4.39:1 проти денного неба `#7fb8e6` при порозі 3.0.
       */
      expect(body, selector).toContain('--scene-ink-accent: #2a5010');
      expect(body, `${selector}: кримсон кристала лишився`).not.toContain('#8e2145');
      expect(body, `${selector}: фіолет кристала лишився`).not.toContain('#5c3390');
    }
  });

  it('риф має власне небо в обох темах', () => {
    /*
     * Риф власного 3D-неба ще не малює, тож крізь нього видно CSS-небо
     * порталу. Без цих правил воно лишалось би фіолетовим кристалічним
     * над синім рифом — і в темній темі, і в світлій.
     */
    const dark = rule(ARTIFACT, "html[data-artifact='reef'] {");
    expect(dark).toContain('--scene-bg: #0c1220');
    expect(dark).toContain('--scene-ink-accent: #8fc0ff');

    const light = rule(ARTIFACT, "html[data-theme='light'][data-artifact='reef'] {");
    expect(light).toContain('--scene-bg: #7fd0d6');
    expect(light).toContain('--scene-ink-accent: #0a5350');
  });

  it('світла тема кристала бере рожевий акцент лічильника, а не фіолетовий', () => {
    /*
     * Власник побачив це першим: на світлому порталі, де все кримсонове,
     * «1 336» лишалось єдиною фіолетовою річчю на екрані.
     *
     * Сам `--accent` (`#a82f55`) сюди не годиться: проти неба він дає
     * 3.09:1, тобто сидить рівно на порозі великого тексту.
     */
    const body = rule(CODE, "[data-theme='light'] {");
    /*
     * Значення рухалось разом зі сценою: `#8e2145` міряли проти
     * блакитного зеніту храму (4.04:1). Печера (ADR-0117) дає камінь
     * `#b3aabd`, проти якого той самий тон падає до 3.83, тож акцент
     * поглиблено до `#7d1c3c` — 4.47:1, та сама рожева родина.
     */
    /*
     * ЗМІНЕНО СВІДОМО (ADR-0210), і ось що саме змінилось у змісті.
     *
     * `#7d1c3c` міряли проти світлого каменю `#b3aabd` — тоді за текстом
     * стояло світле небо, і темне рожеве чорнило було правильним. Тепер
     * за кристалом намальований захід, верх кадру — індиго, і чорнило
     * стало світлим. Вимога цієї перевірки — РОЖЕВА родина, а не
     * фіолетова з темної теми, — лишилась, і вона тримається: `#f0b6de`
     * рожевий, 5.65:1 проти неба в смузі лічильника (виміряно пікселями).
     */
    expect(body).toContain('--scene-ink-accent: #f0b6de');
    expect(body, 'фіолетовий із темної теми лишився у світлій').not.toContain('#5c3390');
    expect(body, 'акцент мусить лишитись рожевим, а не фіолетовим').not.toContain('#d3a6ff');
  });

  it('світлий кристал: шапка читається на небі, яке справді за нею стоїть', () => {
    /*
     * ADR-0271. Числа контрасту в `worldTheme.css` міряли проти заходу, якого
     * за кристалом уже не було, тож небо посвітлішало мовчки. Тут — кольори
     * тла, виміряні пікселями (412×915@2) у смузі кожного рядка БЕЗ сутіні:
     * медіана. Сутінь накладається тією ж арифметикою, що й у браузері.
     */
    const body = rule(CODE, "[data-theme='light'] {");
    const hex = (name: string) => {
      const m = new RegExp(`${name}:\\s*#([0-9a-f]{6})`).exec(body);
      expect(m, name).not.toBeNull();
      return [0, 2, 4].map((o) => parseInt(m![1]!.slice(o, o + 2), 16));
    };
    const world = strip(readFileSync(fileURLToPath(new URL('./artifactWorld.css', import.meta.url)), 'utf8'));
    const layer = rule(world, "[data-world-input='artifact'] .artifact-world::after");
    const height = Number(/height:\s*(\d+)px/.exec(layer)![1]);
    const stops = [...layer.matchAll(/--scene-header-shade\) (\d+)%, transparent\)(?: (\d+)%)?/g)]
      .map((m) => ({ alpha: Number(m[1]) / 100, y: (Number(m[2] ?? 0) / 100) * height }));
    stops.push({ alpha: 0, y: height });
    const alphaAt = (y: number) => {
      const k = stops.findIndex((stop) => stop.y >= y);
      const [from, to] = [stops[k - 1]!, stops[k]!];
      return from.alpha + ((to.alpha - from.alpha) * (y - from.y)) / (to.y - from.y);
    };
    const luminance = (c: number[]) => {
      const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const shade = hex('--scene-header-shade');
    for (const line of [
      { name: 'підпис', ink: '--scene-ink-muted', y: 108, sky: [141, 120, 183], min: 4.5 },
      { name: 'число', ink: '--scene-ink-accent', y: 88, sky: [145, 124, 186], min: 3 },
      { name: 'назва', ink: '--scene-ink', y: 268, sky: [161, 138, 194], min: 3 },
    ]) {
      const a = alphaAt(line.y);
      const back = luminance(line.sky.map((v, i) => v * (1 - a) + shade[i]! * a));
      expect((luminance(hex(line.ink)) + 0.05) / (back + 0.05), line.name).toBeGreaterThanOrEqual(line.min);
    }
  });

  it('світи з темним чорнилом сутіні не успадковують', () => {
    // `[data-theme='light']` стоїть на тому самому `<html>`, тож без явного
    // `transparent` фіолет кристала ліг би на денне небо дерева.
    for (const world of ['tree', 'reef']) {
      expect(rule(ARTIFACT, `html[data-theme='light'][data-artifact='${world}'] {`), world)
        .toContain('--scene-header-shade: transparent');
    }
  });

  it('кристал лишається в worldTheme, а світи — в artifactThemes', () => {
    /*
     * Кристал у `:root` не за старшинством, а структурно: `:root` малює
     * ПЕРШИЙ кадр, до того як провайдери поставлять атрибути. Решта
     * світів — перевизначення за природою, і кожен тримає свою
     * ідентичність в ОДНОМУ блоці.
     */
    expect(CODE).not.toContain("[data-artifact='tree']");
    expect(CODE).not.toContain("[data-artifact='reef']");
    expect(CODE).not.toContain("[data-artifact='crystal']");
    expect(ARTIFACT).not.toContain("[data-artifact='crystal']");
  });
});
