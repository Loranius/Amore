/** Скільки кроків зроблено: відрізок на крок. Число поруч каже те саме словами. */
export function StepBar({ done, total }: { done: number; total: number }) {
  if (total === 0) return null;
  // Понад дюжину відрізків зливаються в пунктир, тож далі — частка.
  const parts = Math.min(total, 12);
  const filled = Math.round((done / total) * parts);
  return (
    <span className="step-bar" aria-hidden="true">
      {Array.from({ length: parts }, (_, index) => <i key={index} data-done={index < filled || undefined} />)}
    </span>
  );
}
