import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import { computeBrewState } from '../../domain/brewCalculator';
import { getGrinderDisplayName, GRINDER_PRESETS, parseGrindSetting } from '../../domain/grinders';
import { elapsedSecondsSince } from '../../domain/timer';
import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from '../../domain/types';
import type { SharedCoffeeBean, SharedGrinder } from '../../domain/communityCatalog';

interface BrewTimerViewProps {
  recipes: BrewRecipe[];
  coffees: CoffeeBean[];
  grinders: Grinder[];
  sharedGrinders?: SharedGrinder[];
  sharedBeans?: SharedCoffeeBean[];
  sharedCoffeeAverages?: Record<string, number>;
  onSaveBrew: (entry: BrewLogEntry) => Promise<void>;
}

function formatTime(sec: number): string {
  const whole = Math.floor(sec);
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function BrewTimerView({
  recipes,
  coffees,
  grinders,
  sharedGrinders = [],
  sharedBeans = [],
  sharedCoffeeAverages = {},
  onSaveBrew,
}: BrewTimerViewProps) {
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(recipes[0]?.id ?? '');
  const [selectedCoffeeId, setSelectedCoffeeId] = useState<string>('');
  const [selectedCommunityBeanId, setSelectedCommunityBeanId] = useState('');
  const [selectedGrinderOption, setSelectedGrinderOption] = useState<string>('');
  const [coffeeGrams, setCoffeeGrams] = useState<number>(recipes[0]?.baseCoffeeGrams ?? 15);
  const [grindSetting, setGrindSetting] = useState<string>('');
  const [grindSettingError, setGrindSettingError] = useState<string>('');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string>('');
  const timerStartedAtRef = useRef<number | null>(null);
  const elapsedBeforeStartRef = useRef(0);

  const selectedRecipe = useMemo(
    () => recipes.find((r) => r.id === selectedRecipeId) ?? recipes[0],
    [recipes, selectedRecipeId]
  );
  const selectedGrinderPreset = useMemo(() => {
    if (!selectedGrinderOption.startsWith('preset:')) return undefined;
    return [...GRINDER_PRESETS, ...sharedGrinders.filter((shared) =>
      !GRINDER_PRESETS.some((preset) =>
        preset.brand.toLowerCase() === shared.brand.toLowerCase() &&
        preset.model.toLowerCase() === shared.model.toLowerCase()
      )
    )].find((preset) => preset.id === selectedGrinderOption.slice('preset:'.length));
  }, [selectedGrinderOption, sharedGrinders]);

  useEffect(() => {
    const startedAt = timerStartedAtRef.current;
    if (!isRunning || startedAt === null) return;
    const interval = window.setInterval(() => {
      const elapsed = elapsedSecondsSince(startedAt, performance.now());
      elapsedBeforeStartRef.current = elapsed;
      setElapsedSec(Math.round(elapsed * 10) / 10);
    }, 100);
    return () => window.clearInterval(interval);
  }, [isRunning]);

  const brewState = useMemo(() => {
    if (!selectedRecipe) return null;
    return computeBrewState(selectedRecipe, coffeeGrams, elapsedSec);
  }, [selectedRecipe, coffeeGrams, elapsedSec]);

  const handleSelectRecipe = (id: string) => {
    setSelectedRecipeId(id);
    const found = recipes.find((r) => r.id === id);
    if (found) {
      setCoffeeGrams(found.baseCoffeeGrams);
    }
    timerStartedAtRef.current = null;
    elapsedBeforeStartRef.current = 0;
    setIsRunning(false);
    setElapsedSec(0);
    setSavedNotice(false);
    setSaveError('');
  };

  const handleReset = () => {
    timerStartedAtRef.current = null;
    elapsedBeforeStartRef.current = 0;
    setIsRunning(false);
    setElapsedSec(0);
    setSavedNotice(false);
    setSaveError('');
  };

  const handleSave = async () => {
    if (!selectedRecipe || !brewState) return;
    const halfGramSteps = coffeeGrams * 2;
    if (
      !Number.isFinite(coffeeGrams) ||
      coffeeGrams < 1 ||
      coffeeGrams > 200 ||
      Math.abs(halfGramSteps - Math.round(halfGramSteps)) > 1e-8
    ) {
      setSaveError('Coffee dose must be between 1 and 200 g in 0.5 g steps.');
      return;
    }

    const parsedGrindSetting = parseGrindSetting(grindSetting);
    if (grindSetting.trim() && parsedGrindSetting === undefined) {
      setGrindSettingError('Enter a number from 1 to 100 with at most one decimal place.');
      return;
    }

    const startedAt = timerStartedAtRef.current;
    const finalElapsedSec = startedAt === null
      ? elapsedSec
      : elapsedSecondsSince(startedAt, performance.now());
    const selectedSavedGrinder = selectedGrinderOption.startsWith('saved:')
      ? grinders.find((grinder) => grinder.id === selectedGrinderOption.slice('saved:'.length))
      : undefined;
    const entry: BrewLogEntry = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      recipeId: selectedRecipe.id,
      coffeeId: selectedCoffeeId || undefined,
      communityBeanId: selectedCommunityBeanId || undefined,
      grinderId: selectedSavedGrinder?.id,
      grinderPresetId: selectedGrinderPreset?.id,
      grinderName: selectedGrinderPreset
        ? getGrinderDisplayName(selectedGrinderPreset)
        : selectedSavedGrinder
          ? getGrinderDisplayName(selectedSavedGrinder)
          : undefined,
      grindSetting: parsedGrindSetting,
      coffeeGrams,
      waterGrams: brewState.totalTargetWaterGrams,
      totalTimeSec: Math.round(finalElapsedSec),
    };
    timerStartedAtRef.current = null;
    elapsedBeforeStartRef.current = finalElapsedSec;
    setIsRunning(false);
    setElapsedSec(Math.round(finalElapsedSec * 10) / 10);
    setSaveError('');
    setSavedNotice(false);
    try {
      await onSaveBrew(entry);
      setSavedNotice(true);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save brew.');
    }
  };

  const handleToggleTimer = () => {
    setSavedNotice(false);
    setSaveError('');
    if (isRunning) {
      const startedAt = timerStartedAtRef.current;
      if (startedAt !== null) {
        const elapsed = elapsedSecondsSince(startedAt, performance.now());
        elapsedBeforeStartRef.current = elapsed;
        setElapsedSec(Math.round(elapsed * 10) / 10);
      }
      timerStartedAtRef.current = null;
      setIsRunning(false);
      return;
    }

    timerStartedAtRef.current = performance.now() - elapsedBeforeStartRef.current * 1000;
    setIsRunning(true);
  };

  if (!selectedRecipe || !brewState) {
    return <div className="card">No recipes available.</div>;
  }

  return (
    <div>
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Brew Assistant</h1>

      <div className="card">
        <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.75rem' }}>
          Recipe
          <select
            className="input-field"
            value={selectedRecipe.id}
            onChange={(e) => handleSelectRecipe(e.target.value)}
          >
            {recipes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} {r.author ? `(${r.author})` : ''}
              </option>
            ))}
          </select>
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <label style={{ fontWeight: 600 }}>
            Coffee Bean (optional)
            <select
              className="input-field"
              value={selectedCoffeeId}
              onChange={(e) => {
                setSelectedCoffeeId(e.target.value);
                setSavedNotice(false);
              }}
            >
              <option value="">— None selected —</option>
              {coffees.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.roaster ? `(${c.roaster})` : ''}
                </option>
              ))}
            </select>
          </label>

          <label style={{ fontWeight: 600 }}>
            Community Coffee (optional)
            <select
              className="input-field"
              value={selectedCommunityBeanId}
              onChange={(e) => {
                setSelectedCommunityBeanId(e.target.value);
                setSavedNotice(false);
              }}
            >
              <option value="">— None selected —</option>
              {sharedBeans.map((bean) => (
                <option key={bean.id} value={bean.id}>
                  {bean.name} {bean.roaster ? `(${bean.roaster})` : ''}
                </option>
              ))}
            </select>
          </label>

          <label style={{ fontWeight: 600 }}>
            Grinder (optional)
            <select
              className="input-field"
              value={selectedGrinderOption}
              onChange={(e) => {
                setSelectedGrinderOption(e.target.value);
                setGrindSetting('');
                setGrindSettingError('');
                setSavedNotice(false);
              }}
            >
              <option value="">— None selected —</option>
              <optgroup label="Built-in hand grinders">
                {GRINDER_PRESETS.filter((preset) => preset.type === 'hand').map((preset) => (
                  <option key={preset.id} value={`preset:${preset.id}`}>
                    {getGrinderDisplayName(preset)}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Built-in electric grinders">
                {GRINDER_PRESETS.filter((preset) => preset.type === 'electric').map((preset) => (
                  <option key={preset.id} value={`preset:${preset.id}`}>
                    {getGrinderDisplayName(preset)}
                  </option>
                ))}
              </optgroup>
              {sharedGrinders.filter((shared) =>
                !GRINDER_PRESETS.some((preset) =>
                  preset.brand.toLowerCase() === shared.brand.toLowerCase() &&
                  preset.model.toLowerCase() === shared.model.toLowerCase()
                )
              ).length > 0 && (
                <optgroup label="Community catalog">
                  {sharedGrinders.filter((shared) =>
                    !GRINDER_PRESETS.some((preset) =>
                      preset.brand.toLowerCase() === shared.brand.toLowerCase() &&
                      preset.model.toLowerCase() === shared.model.toLowerCase()
                    )
                  ).map((grinder) => (
                    <option key={grinder.id} value={`preset:${grinder.id}`}>
                      {getGrinderDisplayName(grinder)}
                    </option>
                  ))}
                </optgroup>
              )}
              {grinders.length > 0 && (
                <optgroup label="My grinders">
                  {grinders.map((g) => (
                    <option key={g.id} value={`saved:${g.id}`}>
                      {getGrinderDisplayName(g)}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <label style={{ fontWeight: 600 }}>
            Coffee Dose [g]
            <input
              type="number"
              min={1}
              max={200}
              step={0.5}
              className="input-field"
              value={coffeeGrams}
              onChange={(e) => {
                setCoffeeGrams(Number(e.target.value) || 0);
                setSavedNotice(false);
                setSaveError('');
              }}
            />
          </label>

          <label style={{ fontWeight: 600 }}>
            Grind Setting (1–100, optional)
            <input
              type="number"
              min={1}
              max={100}
              step={0.1}
              placeholder="e.g. 22.5"
              inputMode="decimal"
              className="input-field"
              value={grindSetting}
              onChange={(e) => {
                setGrindSetting(e.target.value);
                setGrindSettingError('');
                setSavedNotice(false);
                setSaveError('');
              }}
            />
            {grindSettingError && (
              <span role="alert" style={{ display: 'block', marginTop: '0.35rem', color: 'var(--primary)' }}>
                {grindSettingError}
              </span>
            )}
          </label>
        </div>

        <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span className="badge">Target Water: {brewState.totalTargetWaterGrams} g</span>
          {selectedRecipe.waterTempC && (
            <span className="badge">Temp: {selectedRecipe.waterTempC}°C</span>
          )}
          {selectedCommunityBeanId && sharedCoffeeAverages[selectedCommunityBeanId] ? (
            <span className="badge">Community coffee rating: {sharedCoffeeAverages[selectedCommunityBeanId]}/5</span>
          ) : null}
        </div>
      </div>

      <div className="card" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Total Time</div>
        <div style={{ fontSize: '3rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
          {formatTime(elapsedSec)}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.75rem',
            margin: '1rem 0',
            padding: '0.85rem',
            borderRadius: '0.8rem',
            background: 'var(--surface-muted)',
          }}
        >
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Target on Scale Now</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--primary)' }}>
              ~{brewState.suggestedCurrentWaterGrams} g
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Step End Target</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 700 }}>
              {brewState.scaledStepTargetWaterGrams} g
            </div>
          </div>
        </div>

        {brewState.currentStep && (
          <div style={{ marginBottom: '1.1rem' }}>
            <div style={{ marginBottom: '0.35rem' }}>
              <span className="badge">
                {brewState.isPouringPhase ? 'Phase: Pouring' : 'Phase: Rest / Drawdown'}
              </span>
            </div>
            <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>
              Step {brewState.currentStepIndex + 1}/{selectedRecipe.steps.length}:{' '}
              {brewState.currentStep.label} ({Math.ceil(brewState.stepRemainingSec)}s)
            </div>
            {brewState.currentStep.tip && (
              <p style={{ margin: '0.35rem 0 0', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
                {brewState.currentStep.tip}
              </p>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-primary"
            onClick={handleToggleTimer}
          >
            {isRunning ? <Pause size={18} /> : <Play size={18} />}
            <span>{isRunning ? 'Pause' : elapsedSec > 0 ? 'Resume' : 'Start Brew'}</span>
          </button>

          <button type="button" className="btn-secondary" onClick={handleReset}>
            <RotateCcw size={18} />
            <span>Reset</span>
          </button>

          <button type="button" className="btn-secondary" onClick={handleSave}>
            <Check size={18} />
            <span>Save to Journal</span>
          </button>
        </div>

        {savedNotice && (
          <p style={{ marginTop: '0.75rem', color: 'var(--accent)', fontWeight: 600 }}>
            Brew saved to Journal!
          </p>
        )}
        {saveError && (
          <p role="alert" style={{ marginTop: '0.75rem', color: 'var(--primary)', fontWeight: 600 }}>
            {saveError}
          </p>
        )}
      </div>
    </div>
  );
}