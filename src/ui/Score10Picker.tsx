import { useId } from 'react';
import { COMMUNITY_RATING_MAX, COMMUNITY_RATING_MIN } from '../domain/communityCatalog';

interface Score10PickerProps {
  /** Currently selected score, or null when nothing is picked yet. */
  value: number | null;
  onChange: (value: number) => void;
  label?: string;
  min?: number;
  max?: number;
  disabled?: boolean;
}

/**
 * Numeric score picker: a row of buttons (1…10 by default) instead of a
 * dropdown. Keyboard: arrows adjust, Home/End jump, Space/Enter pick.
 */
export function Score10Picker({
  value,
  onChange,
  label = 'Rating',
  min = COMMUNITY_RATING_MIN,
  max = COMMUNITY_RATING_MAX,
  disabled = false,
}: Score10PickerProps) {
  const labelId = useId();
  const scores = Array.from({ length: Math.max(0, max - min + 1) }, (_, index) => min + index);

  const pick = (score: number) => {
    if (disabled) return;
    onChange(score);
  };

  const step = (delta: number) => {
    if (disabled) return;
    const base = value ?? min;
    const next = Math.min(max, Math.max(min, base + delta));
    onChange(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
      <span id={labelId} style={{ fontWeight: 600, fontSize: '0.9rem' }}>
        {label}
        {value !== null ? `: ${value}/${max}` : ''}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            event.preventDefault();
            step(-1);
          } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            event.preventDefault();
            step(1);
          } else if (event.key === 'Home') {
            event.preventDefault();
            pick(min);
          } else if (event.key === 'End') {
            event.preventDefault();
            pick(max);
          }
        }}
      >
        {scores.map((score) => {
          const selected = value === score;
          return (
            <button
              key={score}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${score} out of ${max}`}
              className={selected ? 'btn-primary' : 'btn-secondary'}
              disabled={disabled}
              style={{ minWidth: '2.4rem', padding: '0.4rem 0.5rem', marginBottom: 0 }}
              onClick={() => pick(score)}
            >
              {score}
            </button>
          );
        })}
      </div>
    </div>
  );
}
