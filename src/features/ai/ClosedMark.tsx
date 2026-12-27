import { LockIcon } from '@/components/icons/UiIcon';
import { isAiSection, useAiAccess } from './aiAccess';

/** Замок біля пункту меню, якого цій парі ще не відкрито (ADR-0301). */
export function ClosedMark({ path }: { path: string }) {
  const { isClosed } = useAiAccess();
  if (!isClosed || !isAiSection(path)) return null;
  return (
    <span className="nav-closed" title="Ще в розробці">
      <LockIcon size={18} />
      <span className="sr-only">, ще в розробці</span>
    </span>
  );
}
