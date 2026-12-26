import { afterEach, describe, expect, it } from 'vitest';
import { chooseYear, closeChronicle, openChronicle, readChronicle, reportChronicleCamera, resetChronicle } from './chronicleStore';

afterEach(() => resetChronicle());

describe('стан «Історії росту»', () => {
  it('відкриття не крутить об’єкт: огляд починається з того боку, де стоїть камера', () => {
    reportChronicleCamera(1.3);
    openChronicle();
    expect(readChronicle()).toMatchObject({ open: true, azimuth: 1.3, year: null });
    // Камера рухається далі, але відкрита історія за нею не стрибає.
    reportChronicleCamera(2);
    openChronicle();
    expect(readChronicle().azimuth).toBe(1.3);
  });

  it('другий дотик по обраному року повертає весь об’єкт', () => {
    openChronicle();
    chooseYear(2);
    expect(readChronicle().year).toBe(2);
    chooseYear(3);
    expect(readChronicle().year).toBe(3);
    chooseYear(3);
    expect(readChronicle().year).toBeNull();
  });

  it('закриття забуває рік, а закриту історію рік не відкриває', () => {
    openChronicle();
    chooseYear(1);
    closeChronicle();
    expect(readChronicle()).toMatchObject({ open: false, year: null });
    chooseYear(1);
    expect(readChronicle()).toMatchObject({ open: false, year: null });
  });
});
