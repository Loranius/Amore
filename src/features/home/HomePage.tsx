// ============================================================
// HomePage — артефакт на весь екран і новина під ним.
// ------------------------------------------------------------
// Сцену монтує оболонка, і вона переживає зміну маршруту (ADR-0020);
// тут — лише текст над нею.
// ============================================================
import { Hero } from './Hero';
import { HomeArtifactSwitcher } from './HomeArtifactSwitcher';
import { canSwitchArtifact } from './artifactChoice';
import { useThemeHere } from '@/providers/ThemeProvider';
import { themeOfPart } from '@/lib/dayPart';
import { useDayTime } from '@/lib/useDayTime';
import { useAuth } from '@/providers/AuthProvider';
import { useArtifactWorld } from '../world/artifactWorldContext';
import { useWorldVisibleRoute } from '../world/useWorldVisibleRoute';
import { useEffect } from 'react';
import './home.css';
import { ChronicleSheet } from '../chronicle/ChronicleSheet';
import { closeChronicle, useChronicle } from '../chronicle/chronicleStore';

export function HomePage() {
  const { artifact, selectArtifact } = useArtifactWorld();
  // Перемикач видів — лише власнику; пара бачить свій обраний вид (ADR-0234).
  const explorer = canSwitchArtifact(useAuth().user?.id);
  useWorldVisibleRoute();
  useThemeHere(themeOfPart(useDayTime().part));
  // Хроніка росту (ADR-0238) належить головній: пішли з неї або змінили
  // вид — камера повертається до звичайного кадру.
  useEffect(() => closeChronicle, [artifact]);
  const chronicleOpen = useChronicle().open;

  return (
    <section className="home home--world" data-home-artifact={artifact} data-chronicle={chronicleOpen ? 'open' : undefined}>
      <Hero />
      {explorer && <HomeArtifactSwitcher value={artifact} onChange={selectArtifact} />}
      <ChronicleSheet />
    </section>
  );
}
