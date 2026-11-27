import { useRef, useState, type ChangeEvent } from 'react';
import { Download, Upload } from 'lucide-react';
import { exportBackupJson, importBackupJson } from '../storage/backupJson';
import type { AppRepositories } from '../storage/repositories';

interface BackupCardProps {
  repos: AppRepositories;
  onAfterImport: () => Promise<void>;
}

export function BackupCard({ repos, onAfterImport }: BackupCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<string>('');

  const handleExport = async () => {
    const json = await exportBackupJson(repos);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `coffee-journal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setStatus('Exported JSON backup.');
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const res = await importBackupJson(repos, text);
      await onAfterImport();
      setStatus(
        `Imported: ${res.importedBrews} brews, ${res.importedCoffees} beans, ${res.importedGrinders} grinders, ${res.importedRecipes} recipes.`
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to import JSON backup.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="card">
      <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>JSON Backup</div>
      <p style={{ margin: '0 0 0.85rem', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
        Move local data across browsers or devices without an account.
      </p>
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
        <button type="button" className="btn-secondary" onClick={() => void handleExport()}>
          <Download size={16} />
          <span>Export JSON</span>
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={16} />
          <span>Import JSON</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => void handleFileChange(e)}
        />
      </div>
      {status && (
        <p style={{ margin: '0.65rem 0 0', fontSize: '0.86rem', color: 'var(--accent)', fontWeight: 600 }}>
          {status}
        </p>
      )}
    </div>
  );
}