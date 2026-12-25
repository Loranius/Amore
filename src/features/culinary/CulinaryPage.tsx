// ============================================================
// CulinaryPage — «Кулінарія» (порт вкладок random.js)
// ------------------------------------------------------------
// Дві сабвкладки: Конструктор (AI-майстер) і Улюблені (пул страв).
// ============================================================
import { useState } from 'react';
import { Constructor } from './Constructor';
import { Favorites } from './Favorites';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabBar } from '@/components/ui/TabBar';
import './culinary.css';

type Tab = 'constructor' | 'favorites';

export function CulinaryPage() {
  const [tab, setTab] = useState<Tab>('constructor');
  const [adding, setAdding] = useState(false);

  return (
    <section className="culinary">
      <PageHeader
        title="Кулінарія"
        {...(tab === 'favorites' ? { add: { label: 'Додати страву', onClick: () => setAdding(true) } } : {})}
      />
      <TabBar<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { value: 'constructor', label: 'Нова страва' },
          { value: 'favorites', label: 'Улюблені' },
        ]}
      />

      {tab === 'constructor' ? <Constructor /> : <Favorites adding={adding} onAdded={() => setAdding(false)} />}
    </section>
  );
}
