import type { ReactNode } from 'react';
import { LockIcon } from '@/components/icons/UiIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { AI_SECTIONS, useAiAccess, type AiSectionPath } from './aiAccess';

/** Розділ зі ШІ або, якщо парі його ще не відкрито, замок на його місці (ADR-0301). */
export function AiGate({ path, children }: { path: AiSectionPath; children: ReactNode }) {
  const { isClosed, isPending } = useAiAccess();
  if (isPending) return null;
  if (!isClosed) return <>{children}</>;
  const { title, promise } = AI_SECTIONS[path];
  return (
    <section>
      <PageHeader title={title} />
      <EmptyState icon={<LockIcon size={32} />} title="Ще в розробці" hint={promise} />
    </section>
  );
}
