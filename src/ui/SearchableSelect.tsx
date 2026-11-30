import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { matchesQuery } from '../domain/textSearch';

export interface SearchableSelectOption {
  /** Unique id returned by onChange. */
  id: string;
  /** Visible label. */
  label: string;
  /** Extra searchable text. */
  keywords?: string[];
}

interface SearchableSelectProps {
  /** Selected option id; '' means none. */
  value: string;
  options: SearchableSelectOption[];
  onChange: (id: string) => void;
  label?: string;
  placeholder?: string;
  /** When provided, a first "none" row with id '' is shown (e.g. "— None selected —"). */
  noneLabel?: string;
  disabled?: boolean;
}

/**
 * Searchable dropdown ("combobox"): type to filter, pick one option, keeps
 * the selected id. Not a plain <select>; keyboard + a11y supported. Reuses
 * the shared `matchesQuery` matching.
 */
export function SearchableSelect({
  value,
  options,
  onChange,
  label,
  placeholder,
  noneLabel,
  disabled = false,
}: SearchableSelectProps) {
  const inputId = useId();
  const listId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  const selected = options.find((option) => option.id === value);
  const selectedLabel = selected?.label ?? (value === '' && noneLabel ? noneLabel : '');

  const filtered = options.filter((option) => matchesQuery(query, option.label, ...(option.keywords ?? [])));
  const rows: SearchableSelectOption[] = [
    ...(noneLabel ? [{ id: '', label: noneLabel }] : []),
    ...filtered,
  ];
  const activeRow = rows[activeIndex];

  const open = () => {
    if (disabled) return;
    setIsOpen(true);
    setQuery('');
    setActiveIndex(0);
  };
  const close = () => {
    setIsOpen(false);
    setQuery('');
  };
  const pick = (id: string) => {
    onChange(id);
    close();
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative' }}>
      {label && (
        <label htmlFor={inputId} style={{ display: 'block', fontWeight: 600 }}>
          {label}
        </label>
      )}
      <div style={{ position: 'relative', marginTop: label ? '0.2rem' : undefined }}>
        <input
          id={inputId}
          type="text"
          className="input-field"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={isOpen && activeRow ? `${listId}-opt-${activeIndex}` : undefined}
          disabled={disabled}
          value={isOpen ? query : selectedLabel}
          placeholder={placeholder ?? (noneLabel && value === '' ? noneLabel : undefined)}
          style={{ paddingRight: '2.25rem' }}
          onFocus={open}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              close();
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              if (!isOpen) open();
              setActiveIndex((index) => Math.min(rows.length - 1, index + 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActiveIndex((index) => Math.max(0, index - 1));
            } else if (event.key === 'Enter') {
              if (isOpen && activeRow) {
                event.preventDefault();
                pick(activeRow.id);
              }
            }
          }}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Show ${label ?? 'options'}`}
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => (isOpen ? close() : open())}
          style={{
            position: 'absolute',
            right: '0.45rem',
            top: '50%',
            transform: 'translateY(-50%)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: 'none',
            background: 'transparent',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '0.2rem',
          }}
        >
          <ChevronDown size={16} />
        </button>
      </div>
      {isOpen && (
        <div
          id={listId}
          role="listbox"
          className="card"
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 20,
            maxHeight: '220px',
            overflowY: 'auto',
            padding: '0.25rem',
            marginTop: '0.25rem',
          }}
        >
          {rows.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', padding: '0.5rem', fontSize: '0.85rem' }}>No matches.</div>
          ) : (
            rows.map((option, index) => (
              <button
                key={option.id || '__none__'}
                id={`${listId}-opt-${index}`}
                type="button"
                role="option"
                aria-selected={option.id === value}
                className="btn-secondary"
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  marginBottom: '0.2rem',
                  ...(index === activeIndex ? { borderColor: 'var(--accent)' } : {}),
                }}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => pick(option.id)}
              >
                {option.label}
                {option.id === value ? ' ✓' : ''}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
