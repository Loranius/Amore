export type HomeArtifact = 'crystal' | 'tree';

/** Види сцени: до двох видів порталу — кораловий риф, що лишився в лабораторії. */
export type SceneSpecies = HomeArtifact | 'reef';

export const HOME_ARTIFACT_QUERY_KEY = 'artifact';
export const HOME_ARTIFACT_STORAGE_KEY = 'amore:home-artifact';

const HOME_ARTIFACTS = new Set<HomeArtifact>(['crystal', 'tree']);

export const HOME_ARTIFACT_LABELS: Readonly<Record<HomeArtifact, string>> = {
  crystal: 'Кристал',
  tree: 'Дерево',
};

/**
 * Вид, якого на порталі більше нема (ADR-0280): вулкан під ключем 'reef'.
 * Значення лишається в базі як є, а читається кристалом — однаково на обох
 * телефонах пари, хоч би що лежало в їхньому кеші.
 */
const RETIRED_ARTIFACT = 'reef';

export function parseHomeArtifact(value: string | null | undefined): HomeArtifact | null {
  if (value === RETIRED_ARTIFACT) return 'crystal';
  return value && HOME_ARTIFACTS.has(value as HomeArtifact)
    ? value as HomeArtifact
    : null;
}

/**
 * Explicit laboratory query flags retain compatibility with existing preview
 * links. Otherwise the shareable artifact query wins over the local preference.
 */
export function resolveHomeArtifact(
  search: string,
  storedValue?: string | null,
): HomeArtifact {
  const params = new URLSearchParams(search);
  const engine = params.get('engine');
  if (engine === 'tree-lab') return 'tree';
  if (engine === 'evolution') return 'crystal';

  return parseHomeArtifact(params.get(HOME_ARTIFACT_QUERY_KEY))
    ?? parseHomeArtifact(storedValue)
    ?? 'crystal';
}

/** Removes old renderer-preview flags and publishes one stable Home selection. */
export function withHomeArtifactSearch(search: string, artifact: HomeArtifact): string {
  const params = new URLSearchParams(search);
  params.delete('engine');
  params.delete('treeSource');
  params.delete('treeLod');
  params.set(HOME_ARTIFACT_QUERY_KEY, artifact);
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}
