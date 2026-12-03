import { useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from '../../domain/types';
import type { SharedCoffeeBean } from '../../domain/communityCatalog';
import { getGrinderDisplayName, GRINDER_PRESETS } from '../../domain/grinders';
import { SearchFilter } from '../../ui/SearchFilter';
import { matchesQuery } from '../../domain/textSearch';

interface JournalViewProps {
  brews: BrewLogEntry[];
  recipes: BrewRecipe[];
  coffees: CoffeeBean[];
  sharedBeans: SharedCoffeeBean[];
  grinders: Grinder[];
  sharedRecipes?: BrewRecipe[];
}

export function JournalView({
  brews,
  recipes,
  coffees,
  sharedBeans,
  grinders,
  sharedRecipes = [],
}: JournalViewProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [expandedBrewId, setExpandedBrewId] = useState<string | null>(null);

  const formatTimeSec = (sec: number): string => {
    const minutes = Math.floor(sec / 60);
    const seconds = Math.round(sec % 60);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const findRecipe = (brew: BrewLogEntry): BrewRecipe | undefined =>
    recipes.find((r) => r.id === brew.recipeId) ?? sharedRecipes.find((r) => r.id === brew.recipeId);
  const findBeanName = (brew: BrewLogEntry): string | undefined =>
    coffees.find((c) => c.id === brew.coffeeId)?.name ??
    sharedBeans.find((item) => item.id === brew.communityBeanId)?.name;
  const findGrinderName = (brew: BrewLogEntry): string | undefined => {
    const grinder = grinders.find((g) => g.id === brew.grinderId);
    const grinderPreset = GRINDER_PRESETS.find((preset) => preset.id === brew.grinderPresetId);
    return (grinder && getGrinderDisplayName(grinder)) ?? (grinderPreset && getGrinderDisplayName(grinderPreset)) ?? brew.grinderName;
  };

  const visibleBrews = brews.filter((brew) =>
    matchesQuery(
      query,
      findBeanName(brew),
      findRecipe(brew)?.name,
      findGrinderName(brew),
      brew.grindSettingNote,
      brew.grindSetting,
      brew.createdAt,
      new Date(brew.createdAt).toLocaleString('en-US'),
      `${brew.coffeeGrams} g / ${brew.waterGrams} g`,
      brew.waterTempC !== undefined ? `${brew.waterTempC}°C` : undefined
    )
  );

  // eslint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: visibleBrews.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 96,
    overscan: 6,
  });

  if (brews.length === 0) {
    return (
      <div>
        <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Brew Journal</h1>
        <div className="card">
          No brews logged yet. Switch to <strong>Brew</strong> to start your first cup.
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Brew Journal</h1>
      <SearchFilter
        label="Search brews"
        placeholder="Search brews..."
        value={query}
        onChange={setQuery}
        resultCount={visibleBrews.length}
        totalCount={brews.length}
      />
      {visibleBrews.length === 0 ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>No brews match your search.</div>
      ) : (
        <div
          ref={parentRef}
          style={{ height: '70vh', overflow: 'auto', position: 'relative' }}
        >
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const brew = visibleBrews[virtualRow.index];
              const recipe = findRecipe(brew);
              const beanName = findBeanName(brew);
              const grinderName = findGrinderName(brew);
              const isExpanded = expandedBrewId === brew.id;
              return (
                <div
                  key={brew.id}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`,
                    paddingBottom: '0.75rem',
                  }}
                >
                  <div
                    className="card"
                    style={{
                      marginBottom: 0,
                      cursor: 'pointer',
                      border: isExpanded ? '2px solid var(--accent)' : '1px solid var(--border)',
                      borderRadius: '0.5rem',
                    }}
                    onClick={() => setExpandedBrewId((current) => (current === brew.id ? null : brew.id))}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontWeight: 700 }}>
                        {beanName ?? recipe?.name ?? 'Custom Brew'} — {brew.coffeeGrams} g / {brew.waterGrams} g
                      </div>
                      <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        {isExpanded ? 'Hide details' : 'Show details'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      {new Date(brew.createdAt).toLocaleString('en-US')}
                      {recipe ? ` • ${recipe.name}` : ''}
                      {grinderName ? ` • ${grinderName}` : ''}
                      {brew.grindSetting !== undefined
                        ? ` (${brew.grindSetting})`
                        : brew.grindSettingNote
                          ? ` (${brew.grindSettingNote})`
                          : ''}
                      {brew.totalTimeSec ? ` • ${formatTimeSec(brew.totalTimeSec)}` : ''}
                      {brew.waterTempC !== undefined ? ` • ${brew.waterTempC}°C` : ''}
                    </div>
                    {isExpanded && (
                      <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
                        <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.4rem' }}>Details</div>
                        {beanName && (
                          <div style={{ fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                            <strong>Bean:</strong> {beanName}
                          </div>
                        )}
                        {recipe && (
                          <div style={{ fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                            <strong>Recipe:</strong> {recipe.name}
                          </div>
                        )}
                        {grinderName && (
                          <div style={{ fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                            <strong>Grinder:</strong> {grinderName}
                          </div>
                        )}
                        {brew.grindSetting !== undefined && (
                          <div style={{ fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                            <strong>Grind setting:</strong> {brew.grindSetting}
                          </div>
                        )}
                        {brew.grindSettingNote && (
                          <div style={{ fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                            <strong>Grind note:</strong> {brew.grindSettingNote}
                          </div>
                        )}
                        {brew.waterTempC !== undefined && (
                          <div style={{ fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                            <strong>Water temp:</strong> {brew.waterTempC}°C
                          </div>
                        )}
                        {brew.rating && (
                          <div style={{ fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                            <strong>Rating:</strong> {brew.rating.overall ?? '—'}/10
                          </div>
                        )}
                        {recipe?.steps && recipe.steps.length > 0 && (
                          <>
                            <div style={{ fontWeight: 600, fontSize: '0.9rem', margin: '0.6rem 0 0.4rem' }}>Steps</div>
                            {recipe.steps.map((step) => (
                              <div key={step.id} style={{ fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                                <strong>{step.phase ?? step.label}:</strong> {step.durationSec}s{' '}
                                {step.pourDurationSec !== undefined ? `(pour ${step.pourDurationSec}s)` : ''}{' '}
                                → {step.targetWaterGrams} g
                                {step.tip ? ` — ${step.tip}` : ''}
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
