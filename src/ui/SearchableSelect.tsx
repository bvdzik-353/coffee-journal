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

export interface SearchableSelectSection {
  /** Section heading rendered inside the dropdown (not selectable). */
  label: string;
  options: SearchableSelectOption[];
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
  /**
   * Optional grouped rendering: sections rendered in order with headings between
   * them. When provided, `options` is ignored. Filtering applies per section;
   * empty sections are hidden. Keyboard selection spans all sections.
   */
  sections?: SearchableSelectSection[];
}

function matches(option: SearchableSelectOption, query: string): boolean {
  return matchesQuery(query, option.label, ...(option.keywords ?? []));
}

/**
 * Searchable dropdown ("combobox"): type to filter, pick one option, keeps
 * the selected id. Not a plain <select>; keyboard + a11y supported. Reuses
 * the shared `matchesQuery` matching. Optionally renders grouped `sections`
 * with non-selectable headings.
 */
export function SearchableSelect({
  value,
  options,
  onChange,
  label,
  placeholder,
  noneLabel,
  disabled = false,
  sections,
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

  const allOptions: SearchableSelectOption[] = sections
    ? sections.flatMap((section) => section.options)
    : options;
  const selected = allOptions.find((option) => option.id === value);
  const selectedLabel = selected?.label ?? (value === '' && noneLabel ? noneLabel : '');

  // Filtered groups preserving section structure; empty sections hidden.
  const filteredSections: SearchableSelectSection[] = sections
    ? sections
        .map((section) => ({ label: section.label, options: section.options.filter((o) => matches(o, query)) }))
        .filter((section) => section.options.length > 0)
    : [{ label: '', options: options.filter((o) => matches(o, query)) }].filter((s) => s.options.length > 0);

  const filtered: SearchableSelectOption[] = filteredSections.flatMap((section) => section.options);
  const rows: SearchableSelectOption[] = [
    ...(noneLabel ? [{ id: '', label: noneLabel }] : []),
    ...filtered,
  ];
  // Index offset per option within `filtered`, accounting for `noneLabel` row.
  const noneOffset = noneLabel ? 1 : 0;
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

  const renderOption = (option: SearchableSelectOption, index: number) => (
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
  );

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
            <>
              {noneLabel && renderOption({ id: '', label: noneLabel }, 0)}
              {filteredSections.map((section, sectionIndex) => {
                // Running offset into `filtered`, +1 when a none row is present.
                const offset =
                  noneOffset +
                  filteredSections.slice(0, sectionIndex).reduce((sum, s) => sum + s.options.length, 0);
                return (
                  <div key={section.label || `__section_${sectionIndex}`} role="group" aria-label={section.label || undefined}>
                    {section.label && (
                      <div
                        role="presentation"
                        style={{
                          padding: '0.35rem 0.5rem 0.2rem',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          letterSpacing: '0.04em',
                          textTransform: 'uppercase',
                          color: 'var(--text-muted)',
                          borderTop: sectionIndex > 0 ? '1px solid var(--border)' : undefined,
                          marginTop: sectionIndex > 0 ? '0.25rem' : undefined,
                        }}
                      >
                        {section.label}
                      </div>
                    )}
                    {section.options.map((option, optionIndex) => renderOption(option, offset + optionIndex))}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
