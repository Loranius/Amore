/** Прямокутник у пікселях CSS від лівого верхнього кута. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Над видошукачем стоять кнопки, під ним — панель. */
const TOP = 74, BOTTOM = 178;

/** Видошукач 4:5 — як і відбиток, що з нього вийде. */
export function lensOn(screenWidth: number, screenHeight: number): Rect {
  const width = Math.min(screenWidth * 0.86, (screenHeight - TOP - BOTTOM) * 0.8, 520);
  const height = width * 1.25;
  return {
    x: Math.round((screenWidth - width) / 2),
    y: Math.round(TOP + (screenHeight - TOP - BOTTOM - height) / 2),
    width: Math.round(width),
    height: Math.round(height),
  };
}
