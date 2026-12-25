import { expect, test, type Page } from '@playwright/test';
import { hasVisualCredentials, loginByEmail } from './emailLogin';
/*
 * ІМПОРТІВ ІЗ СТАРОЇ ПІДСИСТЕМИ РИФА ТУТ БІЛЬШЕ НЕМАЄ (ADR-0172).
 *
 * Їх було чотири — `reefFoundationPresentation`, `reefFishSchoolMotion`,
 * `reefFishSchoolPresentation`, `reefMaterialPresentation`, — і всі
 * чотири зникли 25 серпня разом із самою підсистемою («Стару підсистему
 * рифа видалено: −27 403 рядки»). Спека лишилась.
 *
 * Ціна виявилась значно більшою за мертву перевірку рифа: Playwright
 * падав на ЗАВАНТАЖЕННІ модуля, тобто набір не запускався ВЗАГАЛІ. Разом
 * із рифом два тижні не працювали живі перевірки кристала й дерева — ті
 * самі, що стережуть бюджети draw call'ів і трикутників.
 *
 * Мораль: мертвий тест не «просто червоний». Він тягне за собою живі.
 */

async function login(page: Page, url: string) {
  await page.goto(url);
  await loginByEmail(page);
}

test.describe('Home artifact switcher Pixel 8 Pro', () => {
  test.skip(!hasVisualCredentials, 'Visual preview credentials are required');

  test('switches between the accepted Crystal and Tree renderers', async ({ page }) => {
    test.slow();
    await login(page, '?artifact=crystal#/login');

    const home = page.locator('.home');
    const switcher = page.locator('[data-home-artifact-switcher="ready"]');
    await expect(home).toHaveAttribute('data-home-artifact', 'crystal');
    await expect(switcher).toBeVisible();
    await expect(page.locator('[data-evolution-preview="ready"]')).toBeVisible({ timeout: 25_000 });
    // Найбільший текст головної — новина пари, а не назва виду (ADR-0279).
    await expect(home.getByRole('heading', { level: 1 })).not.toBeEmpty();
    await page.screenshot({
      path: 'test-results/home-artifact-crystal-pixel-8-pro.png',
      fullPage: true,
    });

    await switcher.getByRole('button', { name: 'Дерево', exact: true }).click();
    await expect(home).toHaveAttribute('data-home-artifact', 'tree');
    const tree = page.locator('[data-evolution-preview="ready"][data-evolution-species="tree"]');
    await expect(tree).toBeVisible({ timeout: 25_000 });
    await page.screenshot({
      path: 'test-results/home-artifact-tree-pixel-8-pro.png',
      fullPage: true,
    });

    // Вибір артефакта переживає перезавантаження — це та частина, яка
    // стосується перемикача.
    await page.reload();
    await expect(home).toHaveAttribute('data-home-artifact', 'tree');
    await expect(tree).toBeVisible({ timeout: 25_000 });
    await expect(switcher.getByRole('button', { name: 'Дерево', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(switcher.getByRole('button')).toHaveCount(2);
  });
});
