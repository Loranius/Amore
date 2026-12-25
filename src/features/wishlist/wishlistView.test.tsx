import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WishSphere } from './WishSpheres';
import { WishlistGridCard } from './WishlistGridCard';
import { wishPriority, wishPriorityLabel } from './wishPriority';

// ============================================================
// Бажання на екрані: назва видна оку, а не лише читачеві екрана (ADR-0279).
// ============================================================

const place = {
  id: 7, x: 0.5, y: 0.5, layer: 'mid' as const, diameter: 90,
  driftX: 2, driftY: 4, period: 6, phase: 1,
};
const billiards = {
  register: () => {}, onPointerDown: () => {}, wasThrown: () => false,
};

describe('бульбашка', () => {
  it('підписана назвою, видимою під кулею', () => {
    const html = renderToStaticMarkup(
      <WishSphere
        item={{ id: 7, title: 'Навушники', priority: 'high', photos: [] }}
        place={place}
        billiards={billiards}
        onOpen={() => {}}
      />,
    );
    expect(html).toContain('Навушники');
    expect(html).not.toContain('sr-only');
    // Ім'я кнопки — сам текст, а не дубль в атрибуті.
    expect(html).not.toContain('aria-label');
  });
});

describe('картка списку', () => {
  const item = { id: 1, title: 'Книга', price: 450, image_url: null };

  it('показує назву й ціну', () => {
    const html = renderToStaticMarkup(<WishlistGridCard item={item} onOpen={() => {}} />);
    expect(html).toContain('Книга');
    expect(html).toContain('450 ₴');
  });

  it('без ціни мовчить, а не повторює «ціни ще немає» на кожній картці', () => {
    const html = renderToStaticMarkup(
      <WishlistGridCard item={{ ...item, price: null }} onOpen={() => {}} />,
    );
    expect(html).not.toContain('₴');
    expect(html).not.toContain('Ціни');
  });

  it('другий рядок можна замінити датою або станом', () => {
    const html = renderToStaticMarkup(
      <WishlistGridCard item={item} meta="Дарую я" onOpen={() => {}} />,
    );
    expect(html).toContain('Дарую я');
    expect(html).not.toContain('450');
  });
});

describe('вага мрії', () => {
  it('старе «dream» лишається найбажанішим, а порожнє — середнім', () => {
    expect(wishPriority('dream')).toBe('high');
    expect(wishPriority(null)).toBe('medium');
    expect(wishPriorityLabel('low')).toBe('Приємне');
  });
});
