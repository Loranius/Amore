import type { Page } from '@playwright/test';

/**
 * Запечатує портал: жоден запит до Supabase не виходить за межі браузера.
 *
 * Перехоплювати лише ті адреси, про які пам'ятаєш, мало. Набір реєстрації
 * підробляв `couple-register` і вважався безпечним, а сторінка після успіху ще
 * й заходила в портал: вигаданий PIN ішов на живий акаунт з тим самим номером і
 * замикав його на 15 хвилин (ADR-0209, поправка 2026-12-25). Тут навпаки:
 * закрито все, а дозволене називають поіменно.
 *
 * Кличте ПЕРШИМ: Playwright віддає запит останньому доданому перехопленню, тож
 * підробки, додані далі, мають перевагу над цією стіною.
 *
 * @returns запити, яким ніхто не підготував відповіді. Наприкінці тесту
 *   перелік має бути порожній: непорожній означає, що сторінка почала ходити
 *   туди, про що специфікація не знає.
 */
export async function sealSupabase(page: Page): Promise<string[]> {
  const unexpected: string[] = [];
  await page.route('**://*.supabase.co/**', async (route) => {
    const request = route.request();
    unexpected.push(`${request.method()} ${new URL(request.url()).pathname}`);
    await route.abort();
  });
  return unexpected;
}
