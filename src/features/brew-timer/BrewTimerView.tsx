import { useEffect, useMemo, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import { computeBrewState } from '../../domain/brewCalculator';
import { formatGrindSetting, GRINDER_PRESETS } from '../../domain/grinders';
import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from '../../domain/types';

interface BrewTimerViewProps {
  recipes: BrewRecipe[];
  coffees: CoffeeBean[];
  grinders: Grinder[];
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
  onSaveBrew,
}: BrewTimerViewProps) {
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(recipes[0]?.id ?? '');
  const [selectedCoffeeId, setSelectedCoffeeId] = useState<string>('');
  const [selectedGrinderOption, setSelectedGrinderOption] = useState<string>('');
  const [coffeeGrams, setCoffeeGrams] = useState<number>(recipes[0]?.baseCoffeeGrams ?? 15);
  const [grindSetting, setGrindSetting] = useState<string>('');
  const [grindSettingError, setGrindSettingError] = useState<string>('');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  const selectedRecipe = useMemo(
    () => recipes.find((r) => r.id === selectedRecipeId) ?? recipes[0],
    [recipes, selectedRecipeId]
  );
  const selectedGrinderPreset = useMemo(() => {
    if (!selectedGrinderOption.startsWith('preset:')) return undefined;
    return GRINDER_PRESETS.find((preset) => preset.id === selectedGrinderOption.slice('preset:'.length));
  }, [selectedGrinderOption]);

  useEffect(() => {
    if (!isRunning) return;
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => Math.round((prev + 0.1) * 10) / 10);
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
    setIsRunning(false);
    setElapsedSec(0);
    setSavedNotice(false);
  };

  const handleReset = () => {
    setIsRunning(false);
    setElapsedSec(0);
    setSavedNotice(false);
  };

  const handleSave = async () => {
    if (!selectedRecipe || !brewState) return;
    let formattedGrindSetting = grindSetting.trim() || undefined;
    if (selectedGrinderPreset && grindSetting.trim()) {
      const value = Number(grindSetting);
      const { min, max, step } = selectedGrinderPreset.scale;
      const stepOffset = (value - min) / step;
      if (
        !Number.isFinite(value) ||
        value < min ||
        value > max ||
        Math.abs(stepOffset - Math.round(stepOffset)) > 1e-8
      ) {
        setGrindSettingError(`Enter a setting from ${min} to ${max} in steps of ${step}.`);
        return;
      }
      formattedGrindSetting = formatGrindSetting(selectedGrinderPreset, value);
    }

    setIsRunning(false);
    const entry: BrewLogEntry = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      recipeId: selectedRecipe.id,
      coffeeId: selectedCoffeeId || undefined,
      grinderId: selectedGrinderOption.startsWith('saved:')
        ? selectedGrinderOption.slice('saved:'.length)
        : undefined,
      grinderPresetId: selectedGrinderPreset?.id,
      grindSetting: formattedGrindSetting,
      coffeeGrams,
      waterGrams: brewState.totalTargetWaterGrams,
      totalTimeSec: Math.round(elapsedSec),
    };
    await onSaveBrew(entry);
    setSavedNotice(true);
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
              onChange={(e) => setSelectedCoffeeId(e.target.value)}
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
              <optgroup label="Hand grinders">
                {GRINDER_PRESETS.filter((preset) => preset.category === 'manual').map((preset) => (
                  <option key={preset.id} value={`preset:${preset.id}`}>
                    {preset.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Electric grinders">
                {GRINDER_PRESETS.filter((preset) => preset.category === 'electric').map((preset) => (
                  <option key={preset.id} value={`preset:${preset.id}`}>
                    {preset.name}
                  </option>
                ))}
              </optgroup>
              {grinders.length > 0 && (
                <optgroup label="My grinders">
                  {grinders.map((g) => (
                    <option key={g.id} value={`saved:${g.id}`}>
                      {g.name}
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
              }}
            />
          </label>

          <label style={{ fontWeight: 600 }}>
            {selectedGrinderPreset
              ? `${selectedGrinderPreset.scale.label}${selectedGrinderPreset.scale.unit ? ` (${selectedGrinderPreset.scale.unit})` : ''} (optional)`
              : 'Grind Setting (optional)'}
            <input
              type={selectedGrinderPreset ? 'number' : 'text'}
              min={selectedGrinderPreset?.scale.min}
              max={selectedGrinderPreset?.scale.max}
              step={selectedGrinderPreset?.scale.step}
              placeholder={
                selectedGrinderPreset
                  ? `${selectedGrinderPreset.scale.min} to ${selectedGrinderPreset.scale.max}`
                  : 'e.g. 22 clicks'
              }
              className="input-field"
              value={grindSetting}
              onChange={(e) => {
                setGrindSetting(e.target.value);
                setGrindSettingError('');
                setSavedNotice(false);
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
            onClick={() => {
              setSavedNotice(false);
              setIsRunning((v) => !v);
            }}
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
      </div>
    </div>
  );
}