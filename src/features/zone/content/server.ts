// Дорога до серверної функції `zone`. Без заголовків, де можна: простий запит
// не питає дозволу окремим походом, а на слабкому інтернеті це пів секунди.
export class Refused extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(`zone: ${status} ${code}`);
  }
}

const address = (): string => {
  const base = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (!base) throw new Error('zone: VITE_SUPABASE_URL порожня');
  return `${base}/functions/v1/zone`;
};

export interface SendOptions {
  readonly headers?: Record<string, string>;
  readonly timeout?: number;
  /** Дійти, навіть якщо сторінку саме закривають. */
  readonly keepalive?: boolean;
}

/** `Refused` — сервер відповів «ні»; будь-що інше — не доїхало. */
export async function send<T>(body: Record<string, unknown> | Blob, { headers = {}, timeout = 9000, keepalive = false }: SendOptions = {}): Promise<T> {
  const response = await fetch(address(), {
    method: 'POST', headers, keepalive,
    body: body instanceof Blob ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  const answer = (await response.json()) as T & { readonly error?: string };
  // 5xx — збій, а не відмова: за ним гра бере збережене, а не зачиняє двері.
  if (response.status >= 500) throw new Error(`zone: ${response.status}`);
  if (!response.ok) throw new Refused(response.status, answer.error ?? 'unknown');
  return answer;
}
