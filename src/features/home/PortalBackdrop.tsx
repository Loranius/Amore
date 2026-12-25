// ============================================================
// PortalBackdrop — озеро в CSS, поки 3D-сцена вантажиться.
// ------------------------------------------------------------
// Це те, що видно до першого кадру (чанк, дані, шейдери), і єдине тло без
// WebGL. Тож воно мусить бути ТИМ САМИМ місцем, яке потім намалює сцена:
// колись тут жило небо попереднього кристала, і власник бачив його між
// перемиканнями видів («сміття, яке лишилось від попереднього варіанту»).
// Кольори рахує `lakeBackdrop` із палітри озера (ADR-0282) — одні на
// кристал і дерево, бо й озеро в них одне.
// ============================================================
import { type CSSProperties } from 'react';
import { useTheme } from '@/providers/ThemeProvider';
import { lakeBackdrop } from './diorama/lake/lakePalette';
import type { HomeArtifact } from './homeArtifact';
import './portalBackdrop.css';

export function PortalBackdrop({ artifact }: { artifact: HomeArtifact }) {
  const { theme } = useTheme();
  const colours = lakeBackdrop(theme);
  return (
    <div
      className="portal-backdrop"
      aria-hidden="true"
      data-portal-backdrop={artifact}
      style={{
        '--lake-sky': colours.sky,
        '--lake-horizon': colours.horizon,
        '--lake-water': colours.water,
        '--lake-deep': colours.deep,
      } as CSSProperties}
    >
      <div className="portal-backdrop__sky" />
    </div>
  );
}
