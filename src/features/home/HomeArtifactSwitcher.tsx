import { ArtifactIcon } from '@/components/icons/ArtifactIcon';
import { HOME_ARTIFACT_LABELS, type HomeArtifact } from './homeArtifact';

const ARTIFACTS: readonly HomeArtifact[] = ['crystal', 'tree', 'reef'];

/** Перемикач виду — лише для власника (ADR-0234), тому стоїть тихим стовпчиком скраю. */
export function HomeArtifactSwitcher({ value, onChange }: {
  value: HomeArtifact;
  onChange: (artifact: HomeArtifact) => void;
}) {
  return (
    <div className="home-switcher" role="group" aria-label="Об’єкт на Головній" data-home-artifact-switcher="ready">
      {ARTIFACTS.map((artifact) => (
        <button
          key={artifact}
          type="button"
          aria-label={HOME_ARTIFACT_LABELS[artifact]}
          title={HOME_ARTIFACT_LABELS[artifact]}
          aria-pressed={artifact === value}
          data-home-artifact-option={artifact}
          onClick={() => onChange(artifact)}
        >
          <ArtifactIcon artifact={artifact} size={22} />
        </button>
      ))}
    </div>
  );
}
