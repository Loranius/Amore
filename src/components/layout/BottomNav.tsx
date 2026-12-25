// ============================================================
// BottomNav — нижній док: п'ять слотів, артефакт посередині.
// ------------------------------------------------------------
// Середній слот каже, ЩО стоїть на Головній, — значком і назвою обраного
// артефакта: слот без підпису не читався (критика 2026-12-25, ADR-0279).
// ============================================================
import { NavLink, useLocation } from 'react-router-dom';
import { BOTTOM_LEFT, BOTTOM_RIGHT, HOME_ITEM, MORE_ICON, MORE_PREFIXES } from '@/app/nav';
import type { NavItem } from '@/app/nav';
import { ArtifactIcon } from '@/components/icons/ArtifactIcon';
import { HOME_ARTIFACT_LABELS } from '@/features/home/homeArtifact';
import { useArtifactWorld } from '@/features/world/artifactWorldContext';
import { cn } from '@/lib/utils';

function NavButton({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.end ?? false}
      className={({ isActive }) => cn('nav-btn', isActive && 'active')}
    >
      <span className="nav-icon" aria-hidden="true">
        <item.Icon size={22} />
      </span>
      <span className="nav-label">{item.label}</span>
    </NavLink>
  );
}

export function BottomNav({ onOpenMore }: { onOpenMore: () => void }) {
  const { pathname } = useLocation();
  const { artifact } = useArtifactWorld();
  const moreActive = MORE_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + '/'),
  );

  return (
    <nav className="bottom-nav" aria-label="Основна навігація">
      <div className="bottom-nav-inner">
        {BOTTOM_LEFT.map((i) => (
          <NavButton key={i.to} item={i} />
        ))}

        <NavLink
          to={HOME_ITEM.to}
          end
          className={({ isActive }) => cn('nav-btn', isActive && 'active')}
          aria-label={`${HOME_ITEM.label}, ${HOME_ARTIFACT_LABELS[artifact].toLocaleLowerCase('uk')}`}
        >
          <span className="nav-icon" aria-hidden="true">
            <ArtifactIcon artifact={artifact} size={22} />
          </span>
          <span className="nav-label">{HOME_ARTIFACT_LABELS[artifact]}</span>
        </NavLink>

        {BOTTOM_RIGHT.map((i) => (
          <NavButton key={i.to} item={i} />
        ))}

        <button
          type="button"
          className={cn('nav-btn', moreActive && 'active')}
          onClick={onOpenMore}
          aria-haspopup="dialog"
        >
          <span className="nav-icon" aria-hidden="true">
            <MORE_ICON size={22} />
          </span>
          <span className="nav-label">Ще</span>
        </button>
      </div>
    </nav>
  );
}
