import { PageHeader } from '@/components/ui/PageHeader';

/** Порожні кола на місці майбутніх куль: видно, що прийде, і нічого не блимає. */
export function WishlistGridSkeleton() {
  return (
    <div className="wl-skeleton" aria-hidden="true">
      {[104, 88, 72, 88, 104, 72].map((size, index) => (
        <span key={index} style={{ width: size }} />
      ))}
    </div>
  );
}

export function WishlistPageSkeleton() {
  return (
    <section className="wishlist" aria-busy="true">
      <PageHeader title="Вішлист" />
      <div className="wl-skeleton__tabs" aria-hidden="true" />
      <WishlistGridSkeleton />
      <p className="sr-only" role="status">Завантаження бажань…</p>
    </section>
  );
}
