// Перепустка з посилання чи QR: `zone.html#k=…`. Після `#` адреса до сервера
// сторінок не доходить, тож у чужих журналах її нема. `#o=…` — перепустка
// власника з пульта: з нею видно все, а прогрес до сховища не йде.
import type { KeyValueStore } from '../core/save';
import { isKey, readStage, type Stage } from './vault';

const PASS_KEY = 'zone:pass:v1';
const MOST = 4;

export interface Pass {
  readonly owner: boolean;
  /** Найновіша — перша. */
  readonly keys: readonly string[];
  /** До якого етапу перепустки вже довели. */
  readonly landed: Stage;
}

export const NO_PASS: Pass = { owner: false, keys: [], landed: 0 };

export function linkOf(hash: string): { readonly owner: boolean; readonly key: string } | null {
  const words = new URLSearchParams(hash.replace(/^#/, ''));
  for (const [name, owner] of [['k', false], ['o', true]] as const) {
    const key = words.get(name);
    if (isKey(key)) return { owner, key };
  }
  return null;
}

/** Нове посилання додається до попередніх, а між грою й оглядом власника — змінює їх. */
export function withLink(pass: Pass, hash: string): Pass {
  const link = linkOf(hash);
  if (!link) return pass;
  if (link.owner || pass.owner) return link.owner === pass.owner && pass.keys[0] === link.key ? pass : { owner: link.owner, keys: [link.key], landed: 0 };
  return { ...pass, keys: [link.key, ...pass.keys.filter((key) => key !== link.key)].slice(0, MOST) };
}

export function loadPass(store: KeyValueStore | null): Pass {
  try {
    const value = JSON.parse(store?.getItem(PASS_KEY) ?? 'null') as Partial<Pass> | null;
    if (!value || !Array.isArray(value.keys)) return NO_PASS;
    return { owner: value.owner === true, keys: value.keys.filter(isKey).slice(0, MOST), landed: readStage(value.landed) ?? 0 };
  } catch {
    return NO_PASS;
  }
}

/** Не лягло — перепустка є в адресі, тож перезавантаження її прочитає. */
export function savePass(store: KeyValueStore | null, pass: Pass): void {
  try {
    store?.setItem(PASS_KEY, JSON.stringify(pass));
  } catch (error) {
    console.info('[zone] перепустка лишилась в адресі', error);
  }
}
