import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ListOrdered,
  Pause,
  Play,
  RotateCcw,
  Settings2,
} from 'lucide-react';
import { computeBrewState } from '../../domain/brewCalculator';
import { DEFAULT_RECIPES } from '../../domain/v60Recipes';
import { getGrinderDisplayName, GRINDER_PRESETS, parseGrindSetting } from '../../domain/grinders';
import { elapsedSecondsSince } from '../../domain/timer';
import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from '../../domain/types';
import type { SharedGrinder } from '../../domain/communityCatalog';
import { BrewStepsPanel } from './BrewStepsPanel';

interface BrewTimerViewProps {
  recipes: BrewRecipe[];
  coffees: CoffeeBean[];
  grinders: Grinder[];
  sharedGrinders?: SharedGrinder[];
  onSaveBrew: (entry: BrewLogEntry) => Promise<void>;
  onSaveGrinder?: (grinder: Grinder) => Promise<void>;
  onDeleteGrinder?: (id: string) => Promise<void>;
  onSubmitGrinderToCommunity?: (grinder: Grinder) => Promise<void>;
}

type BrewStage = 'setup' | 'brew';

/**
 * Built-in recipes come back from IndexedDB in key order, which would make the
 * default selection arbitrary. Keep them in DEFAULT_RECIPES order and append
 * user-created recipes in the order the caller supplied.
 */
function orderRecipes(recipes: BrewRecipe[]): BrewRecipe[] {
  const builtInRank = new Map(DEFAULT_RECIPES.map((recipe, index) => [recipe.id, index]));
  const builtIns = recipes
    .filter((recipe) => builtInRank.has(recipe.id))
    .sort((a, b) => builtInRank.get(a.id)! - builtInRank.get(b.id)!);
  const others = recipes.filter((recipe) => !builtInRank.has(recipe.id));
  return [...builtIns, ...others];
}

function formatTime(sec: number): string {
  const whole = Math.floor(sec);
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function doseValidationError(grams: number): string | undefined {
  const halfGramSteps = grams * 2;
  if (
    !Number.isFinite(grams) ||
    grams < 1 ||
    grams > 200 ||
    Math.abs(halfGramSteps - Math.round(halfGramSteps)) > 1e-8
  ) {
    return 'Coffee dose must be between 1 and 200 g in 0.5 g steps.';
  }
  return undefined;
}

function grindValidationError(rawValue: string): string | undefined {
  if (rawValue.trim() && parseGrindSetting(rawValue) === undefined) {
    return 'Enter a number from 1 to 100 with at most one decimal place.';
  }
  return undefined;
}

export function BrewTimerView({
  recipes,
  coffees,
  grinders,
  sharedGrinders = [],
  onSaveBrew,
  onSaveGrinder,
  onDeleteGrinder,
  onSubmitGrinderToCommunity,
}: BrewTimerViewProps) {
  const orderedRecipes = useMemo(() => orderRecipes(recipes), [recipes]);
  const [stage, setStage] = useState<BrewStage>('setup');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(orderedRecipes[0]?.id ?? '');
  const [selectedCoffeeId, setSelectedCoffeeId] = useState<string>('');
  const [selectedGrinderOption, setSelectedGrinderOption] = useState<string>('');
  const [communityGrinderSearch, setCommunityGrinderSearch] = useState<string>('');
  const [newGrinderBrand, setNewGrinderBrand] = useState<string>('');
  const [newGrinderModel, setNewGrinderModel] = useState<string>('');
  const [newGrinderType, setNewGrinderType] = useState<'hand' | 'electric'>('hand');
  const [grinderMessage, setGrinderMessage] = useState<string>('');  const [coffeeGrams, setCoffeeGrams] = useState<number>(orderedRecipes[0]?.baseCoffeeGrams ?? 15);
  const [grindSetting, setGrindSetting] = useState<string>('');
  const [grindSettingError, setGrindSettingError] = useState<string>('');
  const [doseError, setDoseError] = useState<string>('');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [showSteps, setShowSteps] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string>('');
  const timerStartedAtRef = useRef<number | null>(null);
  const elapsedBeforeStartRef = useRef(0);

  const selectedRecipe = useMemo(
    () => orderedRecipes.find((r) => r.id === selectedRecipeId) ?? orderedRecipes[0],
    [orderedRecipes, selectedRecipeId]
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

  const selectedBeanLabel = useMemo(() => {
    const localBean = coffees.find((coffee) => coffee.id === selectedCoffeeId);
    return localBean?.name;
  }, [coffees, selectedCoffeeId]);

  const selectedGrinderLabel = useMemo(() => {
    if (selectedGrinderPreset) return getGrinderDisplayName(selectedGrinderPreset);
    if (selectedGrinderOption.startsWith('saved:')) {
      const savedGrinder = grinders.find(
        (grinder) => grinder.id === selectedGrinderOption.slice('saved:'.length)
      );
      return savedGrinder ? getGrinderDisplayName(savedGrinder) : undefined;
    }
    return undefined;
  }, [grinders, selectedGrinderOption, selectedGrinderPreset]);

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

  const resetTimer = () => {
    timerStartedAtRef.current = null;
    elapsedBeforeStartRef.current = 0;
    setIsRunning(false);
    setElapsedSec(0);
    setSavedNotice(false);
    setSaveError('');
  };

  const handleSelectRecipe = (id: string) => {
    setSelectedRecipeId(id);
    const found = orderedRecipes.find((r) => r.id === id);
    if (found) {
      setCoffeeGrams(found.baseCoffeeGrams);
    }
    resetTimer();
    setDoseError('');
    setGrindSettingError('');
    setShowSteps(false);
  };

  const handleReset = () => {
    resetTimer();
  };

  const handleEnterBrew = (skip: boolean) => {
    if (!selectedRecipe) return;
    let nextDose = coffeeGrams;
    let nextGrind = grindSetting;

    if (skip) {
      if (doseValidationError(nextDose)) nextDose = selectedRecipe.baseCoffeeGrams;
      if (grindValidationError(nextGrind)) nextGrind = '';
      setDoseError('');
      setGrindSettingError('');
    } else {
      const doseMessage = doseValidationError(nextDose);
      const grindMessage = grindValidationError(nextGrind);
      setDoseError(doseMessage ?? '');
      setGrindSettingError(grindMessage ?? '');
      if (doseMessage || grindMessage) return;
    }

    setCoffeeGrams(nextDose);
    setGrindSetting(nextGrind);
    resetTimer();
    setStage('brew');
  };

  const handleEditSetup = () => {
    resetTimer();
    setShowSteps(false);
    setStage('setup');
  };

  const handleSave = async () => {
    if (!selectedRecipe || !brewState) return;

    const doseMessage = doseValidationError(coffeeGrams);
    const grindMessage = grindValidationError(grindSetting);
    if (doseMessage || grindMessage) {
      setSaveError(doseMessage ?? grindMessage ?? 'Could not save brew.');
      return;
    }

    const parsedGrindSetting = parseGrindSetting(grindSetting);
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

  const activeStepIndex =
    (isRunning || elapsedSec > 0) && brewState.currentStepIndex >= 0
      ? brewState.currentStepIndex
      : undefined;

  if (stage === 'setup') {
    return (
      <div>
        <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Brew Setup</h1>

        <div className="card">
          <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.75rem' }}>
            Recipe
            <select
              className="input-field"
              value={selectedRecipe.id}
              onChange={(e) => handleSelectRecipe(e.target.value)}
            >
              {orderedRecipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}{r.author ? ` (${r.author})` : ''}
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

            <div style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Grinder (optional)</div>

            {/* Community grinders with text search */}
            <div className="card" style={{ marginBottom: '0.75rem' }}>
              <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Community grinders</div>
              <input
                type="text"
                className="input-field"
                placeholder="Search community grinders..."
                value={communityGrinderSearch}
                onChange={(e) => setCommunityGrinderSearch(e.target.value)}
                style={{ marginBottom: '0.5rem' }}
              />
              <select
                className="input-field"
                value={selectedGrinderOption.startsWith('preset:') && sharedGrinders.some((g) => g.id === selectedGrinderOption.slice('preset:'.length)) ? selectedGrinderOption : ''}
                onChange={(e) => {
                  setSelectedGrinderOption(e.target.value);
                  setGrindSetting('');
                  setGrindSettingError('');
                  setSavedNotice(false);
                }}
              >
                <option value="">— Select community grinder —</option>
                {sharedGrinders
                  .filter((shared) =>
                    !GRINDER_PRESETS.some((preset) =>
                      preset.brand.toLowerCase() === shared.brand.toLowerCase() &&
                      preset.model.toLowerCase() === shared.model.toLowerCase()
                    )
                  )
                  .filter((shared) =>
                    getGrinderDisplayName(shared).toLowerCase().includes(communityGrinderSearch.toLowerCase())
                  )
                  .map((grinder) => (
                    <option key={grinder.id} value={`preset:${grinder.id}`}>
                      {getGrinderDisplayName(grinder)}
                    </option>
                  ))}
              </select>
            </div>

            {/* Built-in presets */}
            <label style={{ fontWeight: 600, display: 'block', marginBottom: '0.75rem' }}>
              Built-in grinders
              <select
                className="input-field"
                value={selectedGrinderOption.startsWith('preset:') && GRINDER_PRESETS.some((p) => p.id === selectedGrinderOption.slice('preset:'.length)) ? selectedGrinderOption : ''}
                onChange={(e) => {
                  setSelectedGrinderOption(e.target.value);
                  setGrindSetting('');
                  setGrindSettingError('');
                  setSavedNotice(false);
                }}
              >
                <option value="">— None selected —</option>
                <optgroup label="Hand">
                  {GRINDER_PRESETS.filter((preset) => preset.type === 'hand').map((preset) => (
                    <option key={preset.id} value={`preset:${preset.id}`}>
                      {getGrinderDisplayName(preset)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Electric">
                  {GRINDER_PRESETS.filter((preset) => preset.type === 'electric').map((preset) => (
                    <option key={preset.id} value={`preset:${preset.id}`}>
                      {getGrinderDisplayName(preset)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>

            {/* My grinders */}
            {grinders.length > 0 && (
              <div className="card" style={{ marginBottom: '0.75rem' }}>
                <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>My grinders</div>
                {grinders.map((g) => (
                  <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0', borderTop: '1px solid var(--border)' }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ flex: 1, textAlign: 'left' }}
                      onClick={() => {
                        setSelectedGrinderOption(`saved:${g.id}`);
                        setGrindSetting('');
                        setGrindSettingError('');
                        setSavedNotice(false);
                      }}
                    >
                      {getGrinderDisplayName(g)} ({g.type})
                    </button>
                    {onSubmitGrinderToCommunity && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={async () => {
                          try {
                            await onSubmitGrinderToCommunity(g);
                            setGrinderMessage('Submitted to community (pending approval).');
                          } catch (e) {
                            setGrinderMessage(e instanceof Error ? e.message : 'Could not submit.');
                          }
                        }}
                        aria-label={`Submit ${getGrinderDisplayName(g)} to community`}
                      >
                        Submit
                      </button>
                    )}
                    {onDeleteGrinder && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={async () => {
                          await onDeleteGrinder(g.id);
                        }}
                        aria-label={`Delete ${getGrinderDisplayName(g)}`}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Add grinder */}
            {onSaveGrinder && (
              <form
                className="card"
                style={{ marginBottom: '0.75rem' }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newGrinderBrand.trim() || !newGrinderModel.trim()) return;
                  await onSaveGrinder({
                    id: crypto.randomUUID(),
                    name: `${newGrinderBrand.trim()} ${newGrinderModel.trim()}`,
                    brand: newGrinderBrand.trim(),
                    model: newGrinderModel.trim(),
                    type: newGrinderType,
                    createdAt: new Date().toISOString(),
                  });
                  setNewGrinderBrand('');
                  setNewGrinderModel('');
                  setNewGrinderType('hand');
                  setGrinderMessage('Grinder saved.');
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Add grinder</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.5rem' }}>
                  <input
                    className="input-field"
                    placeholder="Brand"
                    value={newGrinderBrand}
                    onChange={(e) => setNewGrinderBrand(e.target.value)}
                    required
                  />
                  <input
                    className="input-field"
                    placeholder="Model"
                    value={newGrinderModel}
                    onChange={(e) => setNewGrinderModel(e.target.value)}
                    required
                  />
                  <select
                    className="input-field"
                    value={newGrinderType}
                    onChange={(e) => setNewGrinderType(e.target.value as 'hand' | 'electric')}
                  >
                    <option value="hand">Hand</option>
                    <option value="electric">Electric</option>
                  </select>
                </div>
                <button type="submit" className="btn-primary" style={{ marginTop: '0.5rem' }}>
                  Save Grinder
                </button>
              </form>
            )}

            {grinderMessage && (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>{grinderMessage}</div>
            )}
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
                  setDoseError('');
                  setSavedNotice(false);
                  setSaveError('');
                }}
              />
              {doseError && (
                <span role="alert" style={{ display: 'block', marginTop: '0.35rem', color: 'var(--primary)' }}>
                  {doseError}
                </span>
              )}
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
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn-primary" onClick={() => handleEnterBrew(false)}>
            <ArrowRight size={18} />
            <span>Next: Brew</span>
          </button>
          <button type="button" className="btn-secondary" onClick={() => handleEnterBrew(true)}>
            <span>Skip</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Brew</h1>

      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontWeight: 700 }}>{selectedRecipe.name}</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            {coffeeGrams} g / {brewState.totalTargetWaterGrams} g
            {selectedRecipe.waterTempC !== undefined ? ` · ${selectedRecipe.waterTempC} °C` : ''}
            {selectedBeanLabel ? ` · ${selectedBeanLabel}` : ''}
            {selectedGrinderLabel ? ` · ${selectedGrinderLabel}` : ''}
            {grindSetting.trim() ? ` · grind ${grindSetting}` : ''}
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={handleEditSetup}>
          <Settings2 size={16} />
          <span>Edit setup</span>
        </button>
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
              ~{Math.round(brewState.suggestedCurrentWaterGrams)} g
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

      <div style={{ marginTop: '0.75rem' }}>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setShowSteps((current) => !current)}
          aria-expanded={showSteps}
          aria-controls="brew-steps-panel"
        >
          <ListOrdered size={18} />
          <span>{showSteps ? 'Hide steps' : 'Steps'}</span>
          {showSteps ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {showSteps && (
        <div id="brew-steps-panel" style={{ marginTop: '0.75rem' }}>
          <BrewStepsPanel
            recipe={selectedRecipe}
            coffeeGrams={coffeeGrams}
            activeStepIndex={activeStepIndex}
          />
        </div>
      )}
    </div>
  );
}
