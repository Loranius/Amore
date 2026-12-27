import { isRouteErrorResponse } from 'react-router-dom';

/**
 * Помилка розділу словами для людини (ADR-0300). Раніше на екран ішов сирий
 * `error.message`: «Error creating WebGL context.» не каже парі ані що сталося,
 * ані що робити. Технічний текст лишається в консолі.
 */
export function routeErrorText(error: unknown): string {
  if (isRouteErrorResponse(error)) {
    return error.status === 404 ? 'Такої сторінки немає.' : `Сервер відповів помилкою ${error.status}.`;
  }
  const message = error instanceof Error ? error.message : '';
  if (/webgl/i.test(message)) {
    return 'Браузер не дав полотно для тривимірної сцени. Закрийте зайві вкладки або вимкніть економію заряду й спробуйте ще раз.';
  }
  if (/dynamically imported module|module script failed|preload css|loading chunk/i.test(message)) {
    return 'Файл розділу не завантажився: зв’язок нестійкий або портал щойно оновився. Спробуйте ще раз.';
  }
  // Свої помилки портал кидає українською — їх і показуємо.
  if (/[а-яіїєґ]/i.test(message)) return message;
  return 'Щось зламалось у самому розділі. Решта порталу працює як завжди.';
}
