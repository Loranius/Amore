// ============================================================
// HomePage — артефакт на весь екран і новина під ним.
// ------------------------------------------------------------
// Сцену монтує оболонка, і вона переживає зміну маршруту (ADR-0020);
// тут — лише текст над нею. Де стоїть світ і чиє світло на сторінці, вирішує
// оболонка за адресою (ADR-0297).
// ============================================================
import { Hero } from './Hero';
import { HomeArtifactSwitcher } from './HomeArtifactSwitcher';
import { canSwitchArtifact } from './artifactChoice';
import { useAuth } from '@/providers/AuthProvider';
import { useArtifactWorld } from '../world/artifactWorldContext';
import { useEffect } from 'react';
import './home.css';
import { ChronicleSheet } from '../chronicle/ChronicleSheet';
import { closeChronicle, useChronicle } from '../chronicle/chronicleStore';

export function HomePage() {
  const { artifact, selectArtifact } = useArtifactWorld();
  // Перемикач видів — лише власнику; пара бачить свій обраний вид (ADR-0234).
  const explorer = canSwitchArtifact(useAuth().user?.id);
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
