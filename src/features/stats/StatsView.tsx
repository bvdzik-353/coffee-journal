import type { AppRepositories } from '../../storage/repositories';
import { BackupCard } from '../../ui/BackupCard';

interface StatsViewProps {
  brewCount: number;
  coffeeCount: number;
  grinderCount: number;
  repos: AppRepositories;
  onAfterImport: () => Promise<void>;
}

export function StatsView({ brewCount, coffeeCount, grinderCount, repos, onAfterImport }: StatsViewProps) {
  return (
    <div>
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Stats</h1>
      <div className="card">
        Total local brews: <strong>{brewCount}</strong> • Beans: <strong>{coffeeCount}</strong> • Grinders:{' '}
        <strong>{grinderCount}</strong>
      </div>
      <BackupCard repos={repos} onAfterImport={onAfterImport} />
    </div>
  );
}
