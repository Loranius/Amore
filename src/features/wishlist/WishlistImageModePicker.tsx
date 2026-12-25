import type { WishlistImagePreference } from './wishlistImagePreference';
import { CheckIcon } from '@/components/icons/UiIcon';

interface WishlistImageModePickerProps {
  value: WishlistImagePreference;
  disabled?: boolean;
  hasSavedImage: boolean;
  imageChanged: boolean;
  processing: boolean;
  status: 'idle' | 'processing' | 'success' | 'error';
  onChange: (value: WishlistImagePreference) => void;
  onReprocess: () => void;
}

const OPTIONS: ReadonlyArray<{
  value: WishlistImagePreference;
  label: string;
  description: string;
}> = [
  {
    value: 'auto',
    label: 'Автоматично',
    description: 'Портал сам обере, що краще.',
  },
  {
    value: 'product-cutout',
    label: 'Товар без фону',
    description: 'Для одягу, техніки та предметів.',
  },
  {
    value: 'portrait-cutout',
    label: 'Людина без фону',
    description: 'Для портретів.',
  },
  {
    value: 'photo-cover',
    label: 'Оригінальне фото',
    description: 'Кадр без вирізання.',
  },
];

export function WishlistImageModePicker({
  value,
  disabled = false,
  hasSavedImage,
  imageChanged,
  processing,
  status,
  onChange,
  onReprocess,
}: WishlistImageModePickerProps) {
  const reprocessDisabled = disabled || processing || !hasSavedImage || imageChanged;

  return (
    <div className="form-field">
      <span>Як показувати фото</span>
      <div className="wm-options" role="radiogroup" aria-label="Як показувати фото">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            disabled={disabled || processing}
            onClick={() => onChange(option.value)}
          >
            <span>{option.label}<small>{option.description}</small></span>
            {value === option.value && <CheckIcon size={20} />}
          </button>
        ))}
      </div>

      {hasSavedImage && (
        <button
          type="button"
          className="btn btn-secondary"
          disabled={reprocessDisabled}
          onClick={onReprocess}
        >
          {processing ? 'Обробляємо…' : 'Обробити фото ще раз'}
        </button>
      )}
      <p className="wm-hint" role="status" aria-live="polite">
        {hasSavedImage && imageChanged && 'Спочатку збережіть нове фото.'}
        {status === 'success' && 'Готово, нову версію збережено.'}
        {status === 'error' && 'Не вдалося обробити фото. Спробуйте ще раз.'}
      </p>
    </div>
  );
}
