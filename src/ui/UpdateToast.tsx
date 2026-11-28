import { useRegisterSW } from 'virtual:pwa-register/react';

export function UpdateToast() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: '1rem',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 1000,
        display: 'flex',
        gap: '0.75rem',
        alignItems: 'center',
        padding: '0.75rem 1rem',
        borderRadius: '0.75rem',
        background: 'var(--surface, #1f1a17)',
        color: 'var(--text, #f5efe6)',
        boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
      }}
    >
      <span>A new version is available.</span>
      <button
        type="button"
        className="btn-primary"
        onClick={() => void updateServiceWorker(true)}
      >
        Reload
      </button>
    </div>
  );
}
