import { useId } from 'react';
import { Search, X } from 'lucide-react';

interface SearchFilterProps {
  /** Current query. */
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Accessible label; falls back to placeholder. */
  label?: string;
  /** When both are provided, an aria-live result count is rendered. */
  resultCount?: number;
  totalCount?: number;
}

/**
 * Search field for in-place list filtering. Not a dropdown: type to narrow
 * the list rendered below; a clear button resets.
 */
export function SearchFilter({
  value,
  onChange,
  placeholder = 'Search…',
  label,
  resultCount,
  totalCount,
}: SearchFilterProps) {
  const inputId = useId();
  const showCount = resultCount !== undefined && totalCount !== undefined;
  return (
    <div style={{ marginBottom: '0.6rem' }}>
      <div style={{ position: 'relative' }}>
        <Search size={16} aria-hidden="true" style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
        <input
          id={inputId}
          type="search"
          className="input-field"
          value={value}
          placeholder={placeholder}
          aria-label={label ?? placeholder}
          style={{ paddingLeft: '2rem', paddingRight: value ? '2rem' : undefined }}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && value) {
              event.preventDefault();
              onChange('');
            }
          }}
        />
        {value && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => onChange('')}
            style={{ position: 'absolute', right: '0.45rem', top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', padding: '0.2rem', display: 'inline-flex' }}
          >
            <X size={14} />
          </button>
        )}
      </div>
      {showCount && (
        <div aria-live="polite" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
          {resultCount} / {totalCount} results
        </div>
      )}
    </div>
  );
}
