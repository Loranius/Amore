import { useEffect } from 'react';

/**
 * Режим занурення: маршрут забирає екран собі цілком («Наш шлях», карта
 * «Спогадів»). Док і бічна панель — сусіди `<Outlet/>`, тож сховати їх із
 * середини сторінки може лише кореневий атрибут.
 */
export function useImmersiveRoute(): void {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-immersive', 'true');
    return () => root.removeAttribute('data-immersive');
  }, []);
}
