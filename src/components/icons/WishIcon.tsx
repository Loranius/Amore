// Значки вішлиста: «спільне» й вигляд бульбашками.
import { iconAttrs, type IconProps } from './iconBase';

/**
 * Два кільця — «Разом / Спільне».
 *
 * Не два серця: HeartsIcon у календарі свідомо намальований ОДНИМ
 * серцем (два повні зливались на 18px), тож у чипах вішлиста «Разом» і
 * «Моя мрія» виходили однаковими. Кільця лишаються двома фігурами й на
 * 13 пікселях — це перевірено рендером, а не припущено.
 */
export function TogetherIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <circle cx="9" cy="12" r="5.6" />
      <circle cx="15" cy="12" r="5.6" />
    </svg>
  );
}

/** Бульбашки — «жива хмара мрій». */
export function BubblesIcon({ size = 24, className = '' }: IconProps) {
  return (
    <svg {...iconAttrs(size, className)}>
      <circle cx="9.4" cy="13.6" r="5.4" />
      <circle cx="17" cy="7.6" r="3.4" />
      <circle cx="17.8" cy="16.8" r="2.1" />
    </svg>
  );
}
