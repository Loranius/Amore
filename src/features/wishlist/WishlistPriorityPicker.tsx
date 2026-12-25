import { wishPriorityLabel, type WishPriority } from './wishPriority';

const VALUES: readonly WishPriority[] = ['high', 'medium', 'low'];

/** Вага мрії: три слова в ряд, без окремого аркуша. Повторний тап знімає вибір. */
export function WishlistPriorityPicker({ value, disabled = false, onChange }: {
  value: WishPriority | '';
  disabled?: boolean;
  onChange: (value: WishPriority | '') => void;
}) {
  return (
    <>
      <div className="segmented" role="group" aria-label="Наскільки хочеться">
        {VALUES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            disabled={disabled}
            onClick={() => onChange(option === value ? '' : option)}
          >
            {wishPriorityLabel(option)}
          </button>
        ))}
      </div>
      <small className="wm-hint">Що жаданіше, то більша бульбашка.</small>
    </>
  );
}
