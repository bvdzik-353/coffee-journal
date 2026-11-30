import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface ComboboxInputProps {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}

/**
 * Editable dropdown: suggests common values (including "-" for "not
 * specified") but still allows typing any custom value.
 */
export function ComboboxInput({
  label,
  value,
  options,
  onChange,
  placeholder,
  maxLength = 120,
}: ComboboxInputProps) {
  const inputId = useId();
  const listId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  const query = value.trim().toLowerCase();
  const filteredOptions = options.filter(
    (option) => option === '-' || query.length === 0 || option.toLowerCase().includes(query)
  );

  return (
    <div ref={wrapperRef} style={{ position: 'relative' }}>
      <label htmlFor={inputId} style={{ display: 'block', fontWeight: 600 }}>
        {label}
      </label>
      <div style={{ position: 'relative', marginTop: '0.2rem' }}>
        <input
          id={inputId}
          type="text"
          className="input-field"
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-autocomplete="list"
          style={{ paddingRight: '2.25rem' }}
          onChange={(event) => {
            onChange(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setIsOpen(false);
          }}
        />
        <button
          type="button"
          aria-label={`Show ${label} options`}
          onClick={() => setIsOpen((current) => !current)}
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
          {filteredOptions.map((option) => (
            <button
              key={option}
              type="button"
              role="option"
              aria-selected={option === value}
              className="btn-secondary"
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                marginBottom: '0.2rem',
              }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange(option);
                setIsOpen(false);
              }}
            >
              {option === '-' ? '– Not specified' : option}
            </button>
          ))}
          {filteredOptions.length === 0 && (
            <div style={{ color: 'var(--text-muted)', padding: '0.5rem', fontSize: '0.85rem' }}>
              No matches. Keep typing to use a custom value.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
