import type { ReactNode, SyntheticEvent } from 'react';
import { ChevronRight } from 'lucide-react';

interface CollapsibleSectionProps {
  title: ReactNode;
  children: ReactNode;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}

export function CollapsibleSection({
  title,
  children,
  expanded,
  onExpandedChange,
}: CollapsibleSectionProps) {
  const handleToggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
    onExpandedChange?.(event.currentTarget.open);
  };

  return (
    <details className="card collapsible-section" open={expanded} onToggle={handleToggle}>
      <summary>
        <span className="collapsible-section-title" role="heading" aria-level={2}>{title}</span>
        <ChevronRight className="collapsible-section-arrow" size={18} aria-hidden="true" />
      </summary>
      <div className="collapsible-section-content">{children}</div>
    </details>
  );
}
