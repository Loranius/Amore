import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';

// ============================================================
// Ніч і ранок у горах — один світ, дві пори (ADR-0279).
// ------------------------------------------------------------
// Власник, 2026-12-25: «мені не подобається весь дизайн в цілому… особливо
// фіолетове оформлення». Тут стережеться не смак, а те, що можна
// порахувати: контраст кожної пари ролей, одна мова токенів на весь портал,
// жодного глянцю, скла й фіолету в стилях.
// ============================================================

const ROOT = join(__dirname, '..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

/** Піксельна гра живе за власними правилами (ADR-0239), лабораторії — не портал. */
const SHEETS = globSync('src/**/*.css', { cwd: ROOT })
  .map((file) => file.replaceAll('\\', '/'))
  .filter((file) => !/features\/game\/|treeLab\//.test(file))
  .sort();

function tokensOf(selector: string): Map<string, string> {
  const found = new Map<string, string>();
  postcss.parse(read('src/index.css')).walkRules((rule) => {
    if (!rule.selectors.includes(selector)) return;
    rule.walkDecls(/^--/, (decl) => { found.set(decl.prop, decl.value.trim()); });
  });
  return found;
}

const THEMES = { ніч: tokensOf(':root'), ранок: tokensOf("[data-theme='light']") } as const;
type Theme = keyof typeof THEMES;
const NAMES = Object.keys(THEMES) as Theme[];

function hex(theme: Theme, name: string): string {
  const value = THEMES[theme].get(name);
  if (!value || !/^#[0-9a-f]{6}$/.test(value)) throw new Error(`${theme}: ${name} — ${value ?? 'немає'}`);
  return value;
}

const rgb = (value: string) => [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16) / 255);

function luminance(value: string): number {
  const [r, g, b] = rgb(value).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
}

/** Відтінок і насиченість; для сірих насиченість близька до нуля. */
function hueOf([r, g, b]: number[]): { hue: number; chroma: number } {
  const max = Math.max(r!, g!, b!);
  const chroma = max - Math.min(r!, g!, b!);
  if (chroma === 0) return { hue: 0, chroma };
  const sector = max === r ? ((g! - b!) / chroma + 6) % 6
    : max === g ? (b! - r!) / chroma + 2 : (r! - g!) / chroma + 4;
  return { hue: sector * 60, chroma };
}

describe('дві пори однієї палітри', () => {
  it('перший кадр і темна тема — одне оголошення, а не дві копії', () => {
    expect(tokensOf("[data-theme='dark']")).toEqual(THEMES['ніч']);
  });

  it.each(NAMES)('%s: текст читається на кожній поверхні', (theme) => {
    for (const surface of ['--bg', '--surface', '--surface-2']) {
      expect(contrast(hex(theme, '--text'), hex(theme, surface)), `--text / ${surface}`).toBeGreaterThanOrEqual(7);
      expect(contrast(hex(theme, '--muted'), hex(theme, surface)), `--muted / ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(NAMES)('%s: акцент і стани читаються як текст', (theme) => {
    for (const ink of ['--accent', '--danger', '--ok', '--warn']) {
      for (const surface of ['--bg', '--surface']) {
        expect(contrast(hex(theme, ink), hex(theme, surface)), `${ink} / ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(NAMES)('%s: підпис читається на кожній заливці', (theme) => {
    for (const [ink, fill] of [['--on-action', '--action'], ['--on-select', '--select'], ['--on-danger', '--danger']] as const) {
      expect(contrast(hex(theme, ink), hex(theme, fill)), `${ink} / ${fill}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hex(theme, fill), hex(theme, '--bg')), `${fill} / --bg`).toBeGreaterThanOrEqual(3);
    }
  });

  it('ранок перекриває кожен колір ночі', () => {
    const missing = [...THEMES['ніч']]
      .filter(([, value]) => /#[0-9a-f]{3,8}\b|rgba?\(/.test(value))
      .map(([name]) => name)
      .filter((name) => !THEMES['ранок'].has(name));
    expect(missing).toEqual([]);
  });

  it('браузер і документ починають із того самого ґрунту', () => {
    expect(read('index.html')).toMatch(new RegExp(`html \\{ background: ${hex('ніч', '--bg')}`));
    const provider = read('src/providers/ThemeProvider.tsx');
    expect(provider).toContain(`dark: '${hex('ніч', '--bg')}'`);
    expect(provider).toContain(`light: '${hex('ранок', '--bg')}'`);
  });
});

describe('одна мова стилів на весь портал', () => {
  const offenders = (test: (css: string) => boolean) => SHEETS.filter((file) => test(read(file).replace(/\/\*[\s\S]*?\*\//g, '')));

  it('глянцю, скла й ореолів немає ніде', () => {
    expect(offenders((css) => /--(control|glass|glow)-/.test(css))).toEqual([]);
    expect(offenders((css) => /backdrop-filter/.test(css))).toEqual([]);
  });

  it('другого набору ролей для «світу» немає', () => {
    expect(offenders((css) => /--(world|scene|night)-/.test(css))).toEqual([]);
    expect(offenders((css) => /\[data-artifact|\[data-world=/.test(css))).toEqual([]);
  });

  it('жоден токен не оголошено через самого себе', () => {
    const cyclic: string[] = [];
    for (const file of SHEETS) {
      postcss.parse(read(file)).walkDecls(/^--/, (decl) => {
        if (decl.value.includes(`var(${decl.prop})`)) cyclic.push(`${file}: ${decl.toString()}`);
      });
    }
    expect(cyclic).toEqual([]);
  });

  it('фіолету й малини в стилях немає', () => {
    const violet: string[] = [];
    for (const file of SHEETS) {
      postcss.parse(read(file)).walkDecls((decl) => {
        for (const [literal] of decl.value.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)/g)) {
          const parts = literal.startsWith('#')
            ? (literal.length === 4 ? [...literal.slice(1)].map((c) => parseInt(c + c, 16) / 255) : rgb(literal))
            : literal.slice(literal.indexOf('(') + 1).split(/[\s,/]+/).slice(0, 3).map((v) => Number.parseFloat(v) / 255);
          const { hue, chroma } = hueOf(parts);
          if (chroma > 0.03 && hue > 235 && hue < 345) violet.push(`${file}:${decl.source?.start?.line} ${literal}`);
        }
      });
    }
    expect(violet).toEqual([]);
  });

  it('підписів капітеллю немає', () => {
    expect(offenders((css) => /text-transform:\s*uppercase/.test(css))).toEqual([]);
  });

  it('родина шрифту одна й лежить у самому порталі', () => {
    const families = new Set<string>();
    // «Зона» — окрема сторінка зі своїми шрифтами; портал її стилів не вантажить (ADR-0303).
    for (const file of SHEETS.filter((sheet) => !sheet.replaceAll('\\', '/').includes('features/zone/'))) {
      postcss.parse(read(file)).walkDecls('font-family', (decl) => {
        if (decl.parent?.type === 'atrule') return;
        families.add(decl.value);
      });
    }
    expect([...families].filter((value) => !['inherit', 'var(--font)'].includes(value))).toEqual([]);
    expect(THEMES['ніч'].get('--font')).toMatch(/^'Onest Variable'/);
    expect(read('index.html')).not.toContain('fonts.googleapis.com');
  });

  it('рідні прапорець і список мають вигляд порталу, а не системи', () => {
    const base = read('src/index.css');
    expect(base).toMatch(/:where\(input\[type='checkbox'\]\)\s*\{[^}]*appearance:\s*none/);
    expect(base).toMatch(/:where\(select\)\s*\{[^}]*appearance:\s*none/);
  });

  it('на головній над сценою лише ґрунт під новиною: віньєтка вранці бруднила обрій (ADR-0282)', () => {
    expect(read('src/features/world/artifactWorld.css')).toMatch(/\.artifact-world::after\s*\{/);
    for (const file of ['src/features/home/portalBackdrop.css', 'src/features/home/PortalBackdrop.tsx']) {
      expect(read(file)).not.toContain('portal-vignette');
    }
  });

  it('фільтр тихіший за вкладки: у ряду чипів обране — сіре', () => {
    expect(read('src/index.css')).toMatch(/\.chip-row \.chip\[aria-pressed='true'\][^{]*\{[^}]*var\(--surface-3\)/);
  });

  // Моноширинні цифри в реченні читаються як «1 2 спогадів».
  it('моноширинні цифри — лише в сітці, коді й полі', () => {
    const allowed = /cal-cell-n|sched-cell-num|pf-day|reg-input--code|auth-code|partner-invite-code|sweep-count-input|sizes-|past-value/;
    const loose: string[] = [];
    for (const file of SHEETS) {
      postcss.parse(read(file)).walkDecls('font-variant-numeric', (decl) => {
        const selector = decl.parent?.type === 'rule' ? (decl.parent as postcss.Rule).selector : '';
        if (decl.value.includes('tabular') && !allowed.test(selector)) loose.push(`${file} ${selector}`);
      });
    }
    expect(loose).toEqual([]);
  });
});
