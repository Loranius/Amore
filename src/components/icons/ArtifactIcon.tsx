import type { HomeArtifact } from '@/features/home/homeArtifact';
import { iconAttrs, type IconProps } from './iconBase';

const PATHS: Readonly<Record<HomeArtifact, readonly string[]>> = {
  crystal: ['m12 3 5 6-5 12L7 9l5-6Z', 'M7 9h10', 'M12 3v18'],
  tree: ['M12 21v-7', 'M12 14c-4.400 0-7-2.300-7-5.400C5 5.500 8.100 3 12 3s7 2.500 7 5.600c0 3.100-2.600 5.400-7 5.400Z', 'm12 14 3-3'],
  reef: ['m3.500 20 5.600-9.500h5.800L20.500 20h-17Z', 'M12 7.500c-1-1.200-.6-2.400.3-3.300'],
};

/** Значок обраного артефакта: середина дока й перемикач видів. */
export function ArtifactIcon({ artifact, size = 24, className = '' }: IconProps & { artifact: HomeArtifact }) {
  return (
    <svg {...iconAttrs(size, className)}>
      {PATHS[artifact].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
