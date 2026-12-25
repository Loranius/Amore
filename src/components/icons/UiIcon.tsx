// ============================================================
// Загальні значки дій.
// ------------------------------------------------------------
// Олівець, кошик, око й галочка трапляються не лише на дошці планів —
// вони розсипані по всьому застосунку. Тому вони тут, у спільному
// файлі, а не поруч із першим місцем, де знадобились.
//
// Основа спільна з EventIcon і PlanIcon (iconBase), тож набір лишається
// одним набором навіть коли росте.
// ============================================================
import { iconAttrs, type IconProps } from './iconBase';

export function CheckIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="m5 12.6 4.4 4.4L19 6.8" />
    </svg>
  );
}

export function PencilIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M16.6 3.9a2.2 2.2 0 0 1 3.1 3.1L8.4 18.3l-4.1 1 1-4.1L16.6 3.9Z" />
      <path d="m14.9 5.6 3.1 3.1" />
    </svg>
  );
}

export function TrashIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M4.4 6.6h15.2" />
      <path d="M9.3 6.6V4.8a1.2 1.2 0 0 1 1.2-1.2h3a1.2 1.2 0 0 1 1.2 1.2v1.8" />
      <path d="M6.4 6.6 7.3 19a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.9-12.4" />
      <path d="M10.4 10.2v6.4M13.6 10.2v6.4" />
    </svg>
  );
}

export function CalendarIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <rect x="3.6" y="5.2" width="16.8" height="15.2" rx="2.4" />
      <path d="M3.6 9.8h16.8M8.2 3.4v3.4M15.8 3.4v3.4" />
    </svg>
  );
}

export function StarIcon({ size = 24, className = '', filled = false }: IconProps & { filled?: boolean }) {
  return (
    <svg {...iconAttrs(size, className)} fill={filled ? 'currentColor' : 'none'}>
      <path d="m12 3.6 2.62 5.5 5.88.82-4.28 4.3 1.04 6.02L12 17.3l-5.26 2.94 1.04-6.02L3.5 9.92l5.88-.82L12 3.6Z" />
    </svg>
  );
}

/** Лупа — пошук і порожній результат. */
export function SearchIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <circle cx="10.6" cy="10.6" r="6.6" />
      <path d="m15.4 15.4 4.6 4.6" />
    </svg>
  );
}

/** Хрестик — закрити. */
export function CloseIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="m6.4 6.4 11.2 11.2M17.6 6.4 6.4 17.6" />
    </svg>
  );
}

/** Картинка — вибір фото. */
export function ImageIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <rect x="3.4" y="4.6" width="17.2" height="14.8" rx="2.4" />
      <circle cx="8.6" cy="9.6" r="1.6" />
      <path d="m3.9 16.6 4.5-4.2a2 2 0 0 1 2.7 0l5.2 4.8M14.6 14.2l1.5-1.4a2 2 0 0 1 2.7 0l1.6 1.5" />
    </svg>
  );
}

/** Список — архів геолокацій. */
export function ListIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M9 6.4h11M9 12h11M9 17.6h11" />
      <circle cx="4.8" cy="6.4" r=".95" fill="currentColor" stroke="none" />
      <circle cx="4.8" cy="12" r=".95" fill="currentColor" stroke="none" />
      <circle cx="4.8" cy="17.6" r=".95" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Подарунок — виконане бажання. */
export function GiftIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <rect x="3.6" y="9.4" width="16.8" height="10.8" rx="1.8" />
      <path d="M2.8 9.4h18.4M12 9.4v10.8" />
      <path d="M12 9.4S10.6 4 8.2 4a2.2 2.2 0 0 0 0 5.4M12 9.4S13.4 4 15.8 4a2.2 2.2 0 0 1 0 5.4" />
    </svg>
  );
}

/** Стрілка з рамки — зовнішнє посилання. */
export function ExternalLinkIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M13.4 4.4h6.2v6.2M19.6 4.4 11 13" />
      <path d="M18 14.4v4.2a1.8 1.8 0 0 1-1.8 1.8H5.4a1.8 1.8 0 0 1-1.8-1.8V7.8A1.8 1.8 0 0 1 5.4 6h4.2" />
    </svg>
  );
}

/** Шеврон униз — розкрити список. */
export function ChevronDownIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="m6.6 9.4 5.4 5.2 5.4-5.2" />
    </svg>
  );
}

/** Шеврони вбік — попередній / наступний місяць. */
export function ChevronLeftIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M14.6 6.6 9.4 12l5.2 5.4" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="m9.4 6.6 5.2 5.4-5.2 5.4" />
    </svg>
  );
}

/** Дві стрілки по колу — подія повторюється щороку. */
export function RefreshIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M20.2 11.4a8.2 8.2 0 1 0-.7 5" />
      <path d="M20.4 4.8v6.6h-6.6" />
    </svg>
  );
}

/** Трикутник — відтворити відео. */
export function PlayIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M8.6 5.6 18.8 12 8.6 18.4V5.6Z" />
    </svg>
  );
}

/** Камера з об'єктивом збоку — відеореакція. */
export function VideoIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <rect x="2.8" y="6.4" width="12.6" height="11.2" rx="2.2" />
      <path d="m15.4 10.6 5.8-3v8.8l-5.8-3v-2.8Z" />
    </svg>
  );
}

/** Замок — таємниця всередині пари. */
export function LockIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <rect x="4.6" y="10.4" width="14.8" height="9.8" rx="2.2" />
      <path d="M8.2 10.4V7.8a3.8 3.8 0 0 1 7.6 0v2.6" />
    </svg>
  );
}

/** Торба — сторінка магазину. */
export function BagIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M5.4 7.6h13.2l1.1 11.4a1.6 1.6 0 0 1-1.6 1.8H5.9a1.6 1.6 0 0 1-1.6-1.8L5.4 7.6Z" />
      <path d="M8.8 10V6.8a3.2 3.2 0 0 1 6.4 0V10" />
    </svg>
  );
}

/** Лоток зі стрілкою — «мені». */
export function InboxIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M3.6 13.4h4l1.4 2.4h6l1.4-2.4h4" />
      <path d="M6.6 4.6h10.8l3 8.8v4.2a2 2 0 0 1-2 2H5.6a2 2 0 0 1-2-2v-4.2l3-8.8Z" />
    </svg>
  );
}

/** Силует — конкретна людина. */
export function UserIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <circle cx="12" cy="8" r="3.8" />
      <path d="M4.8 20.4a7.2 7.2 0 0 1 14.4 0" />
    </svg>
  );
}

/** Дві стрілки — перенести між списками. */
export function SwapIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M4 9.2h16M16.4 5.6 20 9.2l-3.6 3.6" />
      <path d="M20 15.8H4M7.6 12.2 4 15.8l3.6 3.6" />
    </svg>
  );
}

/** Плюс — додати. */
export function PlusIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** Риска — «не вказано». Не текстове тире: у списку, де решта пунктів
    мають мальовані значки, символ із шрифту стоїть на іншій висоті. */
export function MinusIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M6.4 12h11.2" />
    </svg>
  );
}

/** Стос — «усі» в фільтрі, коли жоден окремий значок не підходить. */
export function LayersIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="m12 3.6 8.4 4.4-8.4 4.4L3.6 8l8.4-4.4Z" />
      <path d="m3.6 12.4 8.4 4.4 8.4-4.4M3.6 16.8l8.4 4.4 8.4-4.4" />
    </svg>
  );
}

/** Дві риски — пауза: статус плану «Відкладено». */
export function PauseIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M9.4 5.6v12.8M14.6 5.6v12.8" />
    </svg>
  );
}

/** Літак — надіслати. Стрілка вгору тут читалась «нагору сторінки», а
    не «відправити». */
export function BoxIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M3.4 8.2 12 3.6l8.6 4.6v7.6L12 20.4l-8.6-4.6V8.2Z" />
      <path d="M3.4 8.2 12 12.8l8.6-4.6M12 12.8v7.6" />
    </svg>
  );
}

/** Сонце — світла тема. Промені окремими рисками, щоб на 18 px не злипались. */
export function SunIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.6v2.2M12 19.2v2.2M4.36 4.36l1.56 1.56M18.08 18.08l1.56 1.56M2.6 12h2.2M19.2 12h2.2M4.36 19.64l1.56-1.56M18.08 5.92l1.56-1.56" />
    </svg>
  );
}

/** Місяць — темна тема. */
export function MoonIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M20.2 14.3A8.4 8.4 0 0 1 9.7 3.8a8.4 8.4 0 1 0 10.5 10.5Z" />
    </svg>
  );
}

/** Дзвоник — сповіщення увімкнені (покупки → Telegram, ADR-0262). */
export function BellIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M6.2 16.6V11a5.8 5.8 0 0 1 11.6 0v5.6l1.6 1.8H4.6l1.6-1.8Z" />
      <path d="M10 20.4a2.2 2.2 0 0 0 4 0" />
    </svg>
  );
}

/** Перекреслений дзвоник — тихо, без сповіщення (ADR-0262). */
export function BellOffIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M8.4 6.4A5.8 5.8 0 0 1 17.8 11v4.4" />
      <path d="M6.2 11v5.6l-1.6 1.8h12.6" />
      <path d="M10 20.4a2.2 2.2 0 0 0 4 0" />
      <path d="M4 4l16 16" />
    </svg>
  );
}

export function ArrowUpIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <path d="M12 19V5" />
      <path d="m6 11 6-6 6 6" />
    </svg>
  );
}
