import { expect, test } from '@playwright/test';
import { hasVisualCredentials, loginByEmail } from './emailLogin';


test.describe('Amore mobile visual preview', () => {
  test('captures login and authenticated wishlist', async ({ page }, testInfo) => {
    await page.goto('./#/login', { waitUntil: 'networkidle' });
    await expect(page.locator('.auth-screen')).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath('01-login-mobile.png'),
      fullPage: true,
    });

    if (!hasVisualCredentials) {
      testInfo.annotations.push({
        type: 'notice',
        description:
          'Authenticated wishlist capture skipped. Add VISUAL_USER_EMAIL and VISUAL_USER_PASSWORD repository secrets.',
      });
      return;
    }

    await loginByEmail(page);

    await page.waitForURL(/#\/?$/, { timeout: 20_000 });
    await page.goto('./#/wishlist', { waitUntil: 'networkidle' });

    const wishlist = page.locator('.wishlist');
    await expect(wishlist).toBeVisible();

    // Let images and layout settle while reduced-motion keeps the capture stable.
    await page.waitForTimeout(1_200);

    await page.screenshot({
      path: testInfo.outputPath('02-wishlist-mobile-full.png'),
      fullPage: true,
    });

    // ── Бульбашки ─────────────────────────────
    //
    // Типовий вигляд — бульбашки (ADR-0028, вигляд — ADR-0279).
    const sphereField = page.locator('.wl-sphere-field');
    await expect(sphereField).toBeVisible();

    const spheres = sphereField.locator('.wl-sphere');
    const sphereCount = await spheres.count();
    expect(sphereCount).toBeGreaterThan(0);

    // §48: користуватись можна, не розуміючи тривимірної сцени. Сфера — це
    // кнопка з назвою бажання, і саме назву читає програма читання екрана.
    for (let index = 0; index < Math.min(sphereCount, 5); index += 1) {
      await expect(spheres.nth(index)).toHaveAccessibleName(/\S/);
    }

    // І жодна не за краєм: сузір'я розкладається в пікселях поля, а поле —
    // це екран телефона.
    const outside = await sphereField.evaluate((field) => {
      const box = field.getBoundingClientRect();
      return Array.from(field.querySelectorAll('.wl-sphere')).filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.left < box.left - 1
          || rect.right > box.right + 1
          || rect.top < 0
          || rect.bottom > window.innerHeight;
      }).length;
    });
    expect(outside).toBe(0);

    await page.screenshot({
      path: testInfo.outputPath('05-wishlist-spheres.png'),
      fullPage: true,
    });

    // Дотик по сфері відкриває той самий аркуш деталей, що й раніше: змінилось
    // подання, а не дані.
    await spheres.first().click();
    const sphereSheet = page.locator('.wish-sheet');
    await expect(sphereSheet).toBeVisible();
    await expect(sphereSheet.locator('.wish-sheet__title')).not.toBeEmpty();
    await sphereSheet.screenshot({
      path: testInfo.outputPath('05b-wishlist-sphere-details.png'),
    });
    await page.getByRole('button', { name: 'Закрити деталі мрії' }).click();
    await expect(sphereSheet).toBeHidden();

    // Вигляд перемикає одна кнопка в заголовку (ADR-0279).
    await page.getByRole('button', { name: 'Показати списком' }).click();
    const grid = page.locator('.wl-grid');
    await expect(grid).toBeVisible();
    await grid.screenshot({ path: testInfo.outputPath('06-wishlist-grid.png') });

    await page.getByRole('button', { name: 'Показати бульбашками' }).click();
    await expect(sphereField).toBeVisible();
  });
});
