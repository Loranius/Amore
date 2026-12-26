// ============================================================
// Constructor — замовлення страви одним реченням (ADR-0290) і її рецепт
// ------------------------------------------------------------
// Стан цілком у useCulinaryConstructor. Дії результату: в улюблені,
// в покупки, інший варіант, спочатку.
// ============================================================
import { Fragment } from 'react';
import { CartIcon } from '@/components/icons/NavIcon';
import { useCulinaryConstructor } from './useCulinaryConstructor';
import { useDishMutations } from './useDishes';
import { CUL_SENTENCE, inSentence } from './culinaryConstants';

export function Constructor() {
  const c = useCulinaryConstructor();
  const { saveFavorite, toShopping } = useDishMutations();

  if (c.status === 'loading') {
    return (
      <div className="cul-loading" role="status" aria-busy="true">
        <p className="cul-loading-text">Клод вигадує вам страву</p>
        <p className="cul-step-hint">Підбирає інгредієнти, які є в АТБ і Сільпо.</p>
      </div>
    );
  }

  if (c.status === 'error') {
    return (
      <div className="cul-loading" role="alert">
        <p className="cul-loading-text">Не вийшло приготувати ідею</p>
        <p className="cul-step-hint">{c.error ?? 'Спробуйте ще раз за хвилину.'}</p>
        <button type="button" className="btn" onClick={c.generate}>
          Спробувати ще
        </button>
      </div>
    );
  }

  if (c.status === 'result' && c.dish) {
    const d = c.dish;
    const meta = [d.cuisine, d.time_minutes ? `${d.time_minutes} хв` : '', d.difficulty]
      .filter(Boolean)
      .join(', ');
    return (
      <div className="cul-wizard">
        <h2 className="discover-title">{d.title}</h2>
        {meta && (
          <p className="discover-meta">
            <span>{meta}</span>
          </p>
        )}
        {d.description && <p className="cul-desc">{d.description}</p>}
        {d.tools && d.tools.length > 0 && (
          <p className="cul-tools">
            <span>{d.tools.join(', ')}</span>
          </p>
        )}

        <p className="rcp-view-subtitle">
          Інгредієнти {d.servings ? `(на ${d.servings} порції)` : ''}
        </p>
        <div className="rcp-view-ings">
          {d.ingredients.map((i, idx) => (
            <div key={idx} className="rcp-view-ing">
              <span className="rcp-view-ing-name">{i.name}</span>
              <span className="rcp-view-ing-amount">{[i.amount, i.unit].filter(Boolean).join(' ')}</span>
            </div>
          ))}
        </div>

        <p className="rcp-view-subtitle">Приготування</p>
        <ol className="rcp-view-steps">
          {(d.steps ?? []).map((s, idx) => (
            <li key={idx}>{s}</li>
          ))}
        </ol>

        <div className="discover-actions">
          <button type="button" className="btn" onClick={() => toShopping.mutate(d.ingredients)}>
            <CartIcon size={18} />
            <span>Інгредієнти в покупки</span>
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => saveFavorite.mutate({ dish: d, answers: c.answers })}>
            В улюблені
          </button>
          <button type="button" className="btn btn-ghost" onClick={c.generate}>
            Інша страва
          </button>
          <button type="button" className="btn btn-ghost" onClick={c.reset}>
            Відповісти заново
          </button>
        </div>
      </div>
    );
  }

  // status === 'wizard': замовлення одним реченням (ADR-0290).
  const step = c.current;
  return (
    <div className="cul-order">
      <p className="cul-sentence">
        {c.steps.map((one, i) => {
          const words = inSentence(c.answers[one.key] ?? []);
          const { before, blank, after } = CUL_SENTENCE[one.key];
          return (
            <Fragment key={one.key}>
              {before}{' '}
              {/* Розділовий знак тримається пропуску: сам на новий рядок не йде. */}
              <span className="cul-slot">
                <button
                  type="button"
                  className="cul-blank"
                  data-empty={words === '' || undefined}
                  aria-pressed={i === c.step}
                  aria-label={`${one.title} ${words || 'не обрано'}`}
                  onClick={() => c.goTo(i)}
                >
                  {words || blank}
                </button>{after}
              </span>{' '}
            </Fragment>
          );
        })}
      </p>

      <div className="cul-pick" key={step.key} role="group" aria-label={step.title}>
        <p className="cul-step-hint">{step.title} <span>{step.hint}</span></p>
        <div className="cul-chips">
          {step.options.map((o) => (
            <button
              key={o}
              type="button"
              className="chip"
              aria-pressed={c.chosen.includes(o)}
              onClick={() => c.select(o)}
            >
              {o}
            </button>
          ))}
        </div>
      </div>

      <div className="cul-nav">
        {c.complete ? (
          <button type="button" className="btn" onClick={c.generate}>Створити страву</button>
        ) : (
          <>
            <button type="button" className="btn btn-ghost" onClick={c.fillRest}>Решту навмання</button>
            {step.multi && <button type="button" className="btn" disabled={!c.canNext} onClick={c.next}>Далі</button>}
          </>
        )}
      </div>
    </div>
  );
}
