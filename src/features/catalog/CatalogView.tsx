import { useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { Cog, LogIn, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { getGrinderDisplayName } from '../../domain/grinders';
import {
  ROAST_LEVEL_OPTIONS,
  formatRoastLevel,
  getCoffeeBeanCommunityMissingFields,
} from '../../domain/coffeeBean';
import type { CoffeeBean, Grinder, RoastLevel } from '../../domain/types';
import type { SharedCoffeeBean, SharedGrinder } from '../../domain/communityCatalog';
import { CoffeeBeanIcon } from '../../ui/CoffeeBeanIcon';
import { ComboboxInput } from '../../ui/ComboboxInput';
import { CollapsibleSection } from '../../ui/CollapsibleSection';
import { SearchFilter } from '../../ui/SearchFilter';
import { matchesQuery } from '../../domain/textSearch';

interface CatalogViewProps {
  view: 'beans' | 'grinders';
  coffees: CoffeeBean[];
  grinders: Grinder[];
  sharedGrinders?: SharedGrinder[];
  sharedBeans?: SharedCoffeeBean[];
  isCloudConfigured?: boolean;
  isSignedIn?: boolean;
  onSaveCoffee: (bean: CoffeeBean) => Promise<void>;
  onDeleteCoffee: (id: string) => Promise<void>;
  onSaveGrinder: (grinder: Grinder) => Promise<void>;
  onDeleteGrinder: (id: string) => Promise<void>;
  onSubmitCoffeeToCommunity?: (bean: CoffeeBean) => Promise<void>;
  onSubmitGrinderToCommunity?: (grinder: Grinder) => Promise<void>;
  onRequestSignIn?: () => void;
}

const MIN_TASTING_NOTES = 2;
const MAX_TASTING_NOTES = 5;
const MAX_BEAN_VALUES = 5;

const BASE_PROCESS_OPTIONS = [
  '-',
  'Washed',
  'Natural',
  'Honey',
  'Anaerobic',
  'Wet Hulled',
  'Pulped Natural',
  'Carbonic Maceration',
];

const BASE_VARIETY_OPTIONS = [
  '-',
  'Gesha',
  'Bourbon',
  'Typica',
  'Caturra',
  'Catuai',
  'Pacamara',
  'SL28',
  'SL34',
  '74110',
  '74158',
];

const BASE_COUNTRY_OPTIONS = [
  '-',
  'Ethiopia',
  'Kenya',
  'Colombia',
  'Brazil',
  'Costa Rica',
  'Guatemala',
  'Honduras',
  'El Salvador',
  'Panama',
  'Peru',
  'Bolivia',
  'Ecuador',
  'Mexico',
  'Rwanda',
  'Burundi',
  'Tanzania',
  'Uganda',
  'Indonesia',
  'India',
  'Yemen',
  'Vietnam',
];

interface TastingNoteField {
  id: string;
  value: string;
}

interface BeanValueField {
  id: string;
  value: string;
}

function createTastingNote(): TastingNoteField {
  return { id: crypto.randomUUID(), value: '' };
}

function createInitialTastingNotes(): TastingNoteField[] {
  return [createTastingNote(), createTastingNote()];
}

function createBeanValueField(value = ''): BeanValueField {
  return { id: crypto.randomUUID(), value };
}

function createInitialBeanValueFields(): BeanValueField[] {
  return [createBeanValueField()];
}

function withSavedOptions(base: string[], saved: Array<string | string[] | undefined>): string[] {
  const options = new Set(base);
  for (const item of saved) {
    const values = Array.isArray(item) ? item : [item];
    for (const value of values) {
      const trimmed = value?.trim();
      if (trimmed) options.add(trimmed);
    }
  }
  return Array.from(options);
}

function getSafeHttpUrl(value?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function grindersMatch(
  left: { brand?: string; model?: string },
  right: { brand?: string; model?: string }
): boolean {
  const leftBrand = (left.brand ?? '').trim().toLowerCase();
  const leftModel = (left.model ?? '').trim().toLowerCase();
  if (!leftBrand || !leftModel) return false;
  return (
    leftBrand === (right.brand ?? '').trim().toLowerCase() &&
    leftModel === (right.model ?? '').trim().toLowerCase()
  );
}

function CatalogView({
  view,
  coffees,
  grinders,
  sharedGrinders = [],
  sharedBeans = [],
  isCloudConfigured = false,
  isSignedIn = false,
  onSaveCoffee,
  onDeleteCoffee,
  onSaveGrinder,
  onDeleteGrinder,
  onSubmitCoffeeToCommunity,
  onSubmitGrinderToCommunity,
  onRequestSignIn,
}: CatalogViewProps) {
  const [grinderBrand, setGrinderBrand] = useState('');
  const [grinderModel, setGrinderModel] = useState('');
  const [grinderType, setGrinderType] = useState<'hand' | 'electric'>('hand');

  const [beanQuery, setBeanQuery] = useState('');
  const [grinderQuery, setGrinderQuery] = useState('');

  const [communityGrinderQuery, setCommunityGrinderQuery] = useState('');
  const [isCommunityDropdownOpen, setIsCommunityDropdownOpen] = useState(false);
  const [communityMessage, setCommunityMessage] = useState('');

  const [communityBeanQuery, setCommunityBeanQuery] = useState('');
  const [isCommunityBeanDropdownOpen, setIsCommunityBeanDropdownOpen] = useState(false);
  const [communityBeanMessage, setCommunityBeanMessage] = useState('');

  const [submittingGrinderId, setSubmittingGrinderId] = useState<string | null>(null);
  const [submittedGrinderIds, setSubmittedGrinderIds] = useState<string[]>([]);
  const [grinderActionMessage, setGrinderActionMessage] = useState('');
  const [grinderActionError, setGrinderActionError] = useState('');

  const [submittingBeanId, setSubmittingBeanId] = useState<string | null>(null);
  const [submittedBeanIds, setSubmittedBeanIds] = useState<string[]>([]);

  const [formError, setFormError] = useState('');

  const [beanName, setBeanName] = useState('');
  const [roaster, setRoaster] = useState('');
  const [roastLevel, setRoastLevel] = useState<RoastLevel>('light');
  const [process, setProcess] = useState('');
  const [varieties, setVarieties] = useState<BeanValueField[]>(createInitialBeanValueFields);
  const [country, setCountry] = useState('');
  const [regions, setRegions] = useState<BeanValueField[]>(createInitialBeanValueFields);
  const [sourceUrl, setSourceUrl] = useState('');
  const [personalNotes, setPersonalNotes] = useState('');
  const [tastingNotes, setTastingNotes] = useState<TastingNoteField[]>(createInitialTastingNotes);
  const [isSubmittingBean, setIsSubmittingBean] = useState(false);
  const [beanActionMessage, setBeanActionMessage] = useState('');
  const [editingBean, setEditingBean] = useState<CoffeeBean | null>(null);
  const [isBeanFormExpanded, setIsBeanFormExpanded] = useState(false);
  const beanDraftIdRef = useRef<string | null>(null);
  const beanFormRef = useRef<HTMLFormElement>(null);

  const processOptions = withSavedOptions(
    BASE_PROCESS_OPTIONS,
    coffees.map((coffee) => coffee.process)
  );
  const varietyOptions = withSavedOptions(
    BASE_VARIETY_OPTIONS,
    coffees.map((coffee) => coffee.variety)
  );
  const countryOptions = withSavedOptions(
    BASE_COUNTRY_OPTIONS,
    coffees.map((coffee) => coffee.country)
  );
  const regionOptions = withSavedOptions(
    ['-'],
    coffees.map((coffee) => coffee.region)
  );

  const filteredBeans = coffees.filter((bean) =>
    matchesQuery(
      beanQuery,
      bean.name,
      bean.roaster,
      bean.roastLevel ? formatRoastLevel(bean.roastLevel) : undefined,
      bean.country,
      bean.region?.join(', '),
      bean.process,
      bean.variety?.join(', '),
      bean.personalNotes,
      bean.tastingNotes.join(' ')
    )
  );

  const filteredGrinders = grinders.filter((g) => matchesQuery(grinderQuery, g.name, g.brand, g.model, g.type));

  const handleAddGrinder = async (e: FormEvent) => {
    e.preventDefault();
    const brand = grinderBrand.trim();
    const model = grinderModel.trim();
    if (!brand || !model) return;

    try {
      await onSaveGrinder({
        id: crypto.randomUUID(),
        name: `${brand} ${model}`,
        brand,
        model,
        type: grinderType,
        createdAt: new Date().toISOString(),
      });

      setGrinderBrand('');
      setGrinderModel('');
      setFormError('');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save grinder.');
    }
  };

  const handleSubmitGrinderToCommunity = async (grinder: Grinder) => {
    if (!onSubmitGrinderToCommunity) return;
    setSubmittingGrinderId(grinder.id);
    setGrinderActionMessage('');
    setGrinderActionError('');
    try {
      await onSubmitGrinderToCommunity(grinder);
      setSubmittedGrinderIds((current) =>
        current.includes(grinder.id) ? current : [...current, grinder.id]
      );
      setGrinderActionMessage(`${getGrinderDisplayName(grinder)} submitted for community review.`);
    } catch (error) {
      setGrinderActionError(error instanceof Error ? error.message : 'Could not submit grinder.');
    } finally {
      setSubmittingGrinderId(null);
    }
  };

  const filteredSharedBeans = sharedBeans.filter((bean) =>
    bean.name.toLowerCase().includes(communityBeanQuery.toLowerCase()) ||
    (bean.roaster ?? '').toLowerCase().includes(communityBeanQuery.toLowerCase())
  );

  const filteredSharedGrinders = sharedGrinders.filter((shared) =>
    getGrinderDisplayName(shared).toLowerCase().includes(communityGrinderQuery.toLowerCase())
  );

  const handleAddCommunityBean = async (bean: SharedCoffeeBean) => {
    const alreadyExists = coffees.some(
      (c) => c.name.toLowerCase() === bean.name.trim().toLowerCase() && (c.roaster ?? '') === (bean.roaster ?? '')
    );
    if (alreadyExists) {
      setCommunityBeanMessage('This bean is already in your list.');
      return;
    }
    setSubmittingBeanId(bean.id);
    setCommunityBeanMessage('');
    try {
      await onSaveCoffee({
        id: crypto.randomUUID(),
        name: bean.name.trim(),
        roaster: bean.roaster?.trim() || undefined,
        roastLevel: 'light',
        process: '-',
        variety: ['-'],
        country: '-',
        region: ['-'],
        sourceUrl: undefined,
        tastingNotes: ['-', '-'],
        personalNotes: undefined,
        createdAt: new Date().toISOString(),
      });
      setSubmittedBeanIds((current) => (current.includes(bean.id) ? current : [...current, bean.id]));
      setCommunityBeanMessage(`${bean.name} added to your beans.`);
      setCommunityBeanQuery('');
      setIsCommunityBeanDropdownOpen(false);
    } catch (error) {
      setCommunityBeanMessage(error instanceof Error ? error.message : 'Could not add bean.');
    } finally {
      setSubmittingBeanId(null);
    }
  };

  const handleAddCommunityGrinder = async (shared: SharedGrinder) => {
    const alreadyExists = grinders.some((g) => grindersMatch(g, shared));
    if (alreadyExists) {
      setCommunityMessage('This grinder is already in your list.');
      return;
    }
    setSubmittingGrinderId(shared.id);
    setCommunityMessage('');
    try {
      await onSaveGrinder({
        id: crypto.randomUUID(),
        name: `${shared.brand} ${shared.model}`,
        brand: shared.brand,
        model: shared.model,
        type: shared.type,
        createdAt: new Date().toISOString(),
      });
      setSubmittedGrinderIds((current) => (current.includes(shared.id) ? current : [...current, shared.id]));
      setCommunityMessage('Community grinder added to your grinders.');
      setCommunityGrinderQuery('');
      setIsCommunityDropdownOpen(false);
    } catch (error) {
      setCommunityMessage(error instanceof Error ? error.message : 'Could not add grinder.');
    } finally {
      setSubmittingGrinderId(null);
    }
  };

  const getBeanDraftId = () => {
    if (!beanDraftIdRef.current) beanDraftIdRef.current = crypto.randomUUID();
    return beanDraftIdRef.current;
  };

  const buildBean = (id: string, createdAt: string): CoffeeBean => {
    const variety = varieties.map((field) => field.value.trim()).filter(Boolean);
    const region = regions.map((field) => field.value.trim()).filter(Boolean);
    return {
      id,
      name: beanName.trim(),
      roaster: roaster.trim() || undefined,
      roastLevel,
      process: process.trim() || undefined,
      variety: variety.length ? variety : undefined,
      country: country.trim() || undefined,
      region: region.length ? region : undefined,
      sourceUrl: sourceUrl.trim() || undefined,
      tastingNotes: tastingNotes.map((note) => note.value.trim()).filter(Boolean),
      personalNotes: personalNotes.trim() || undefined,
      createdAt,
    };
  };

  const resetBeanForm = () => {
    setBeanName('');
    setRoaster('');
    setRoastLevel('light');
    setProcess('');
    setVarieties(createInitialBeanValueFields());
    setCountry('');
    setRegions(createInitialBeanValueFields());
    setSourceUrl('');
    setPersonalNotes('');
    setTastingNotes(createInitialTastingNotes());
    setEditingBean(null);
    setIsBeanFormExpanded(false);
    beanDraftIdRef.current = null;
  };

  const updateTastingNote = (id: string, value: string) => {
    setTastingNotes((current) =>
      current.map((note) => (note.id === id ? { ...note, value } : note))
    );
  };

  const addTastingNote = () => {
    setTastingNotes((current) =>
      current.length >= MAX_TASTING_NOTES ? current : [...current, createTastingNote()]
    );
  };

  const removeTastingNote = (id: string) => {
    setTastingNotes((current) =>
      current.length <= MIN_TASTING_NOTES ? current : current.filter((note) => note.id !== id)
    );
  };

  const updateBeanValue = (
    setFields: Dispatch<SetStateAction<BeanValueField[]>>,
    id: string,
    value: string
  ) => {
    setFields((current) => current.map((field) => field.id === id ? { ...field, value } : field));
  };

  const addBeanValue = (setFields: Dispatch<SetStateAction<BeanValueField[]>>) => {
    setFields((current) => current.length >= MAX_BEAN_VALUES ? current : [...current, createBeanValueField()]);
  };

  const removeBeanValue = (
    setFields: Dispatch<SetStateAction<BeanValueField[]>>,
    id: string
  ) => {
    setFields((current) => current.length <= 1 ? current : current.filter((field) => field.id !== id));
  };

  const handleCancelEdit = () => {
    resetBeanForm();
    setFormError('');
    setBeanActionMessage('');
  };

  const handleEditBean = (bean: CoffeeBean) => {
    setEditingBean(bean);
    setIsBeanFormExpanded(true);
    setBeanName(bean.name);
    setRoaster(bean.roaster ?? '');
    setRoastLevel(bean.roastLevel ?? 'light');
    setProcess(bean.process ?? '');
    setVarieties((bean.variety?.length ? bean.variety : ['']).map((value) => createBeanValueField(value)));
    setCountry(bean.country ?? '');
    setRegions((bean.region?.length ? bean.region : ['']).map((value) => createBeanValueField(value)));
    setSourceUrl(bean.sourceUrl ?? '');
    setPersonalNotes(bean.personalNotes ?? '');

    const values =
      bean.tastingNotes.length > 0 ? [...bean.tastingNotes] : ['', ''];
    while (values.length < MIN_TASTING_NOTES) values.push('');
    setTastingNotes(values.map((value) => ({ id: crypto.randomUUID(), value })));

    setFormError('');
    setBeanActionMessage('');
    beanDraftIdRef.current = null;
    try {
      beanFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch {
      // scrolling is best-effort (e.g. not implemented in jsdom)
    }
  };

  const handleAddBean = async (e: FormEvent) => {
    e.preventDefault();
    if (!beanName.trim()) {
      setFormError('Coffee Name is required.');
      return;
    }

    const wasEditing = Boolean(editingBean);
    const id = editingBean?.id ?? getBeanDraftId();
    const createdAt = editingBean?.createdAt ?? new Date().toISOString();

    try {
      await onSaveCoffee(buildBean(id, createdAt));
      resetBeanForm();
      setFormError('');
      setBeanActionMessage(wasEditing ? 'Coffee bean updated.' : 'Coffee bean saved.');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save coffee bean.');
    }
  };

  const handleSubmitBeanToCommunity = async () => {
    if (!onSubmitCoffeeToCommunity) return;
    if (editingBean) return;
    if (!beanName.trim()) {
      setFormError('Coffee Name is required.');
      return;
    }

    const bean = buildBean(getBeanDraftId(), new Date().toISOString());
    const missingFields = getCoffeeBeanCommunityMissingFields(bean);
    setBeanActionMessage('');
    if (missingFields.length > 0) {
      setFormError(
        `To submit to Community, fill in: ${missingFields.join(', ')}. Use "-" where a value is not known.`
      );
      return;
    }

    setIsSubmittingBean(true);
    setFormError('');
    let savedLocally = false;
    try {
      await onSaveCoffee(bean);
      savedLocally = true;
      await onSubmitCoffeeToCommunity(bean);
      resetBeanForm();
      setBeanActionMessage('Coffee bean saved and submitted for community review.');
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Could not submit coffee bean.';
      setFormError(
        savedLocally ? `Saved locally, but community submission failed: ${reason}` : reason
      );
    } finally {
      setIsSubmittingBean(false);
    }
  };

  return (
    <div>
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>{view === 'beans' ? 'Beans' : 'Grinders'}</h1>
      {formError && <p role="alert" style={{ color: 'var(--primary)' }}>{formError}</p>}

      {view === 'beans' && (
        <>
          {isCloudConfigured && isSignedIn && (
            <CollapsibleSection title="Community Beans">
              <div>
              <div style={{ position: 'relative', marginBottom: '0.5rem' }}>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Search community beans..."
                  value={communityBeanQuery}
                  onFocus={() => setIsCommunityBeanDropdownOpen(true)}
                  onChange={(e) => {
                    setCommunityBeanQuery(e.target.value);
                    setIsCommunityBeanDropdownOpen(true);
                  }}
                  onBlur={() => setTimeout(() => setIsCommunityBeanDropdownOpen(false), 150)}
                />
                {isCommunityBeanDropdownOpen && (
                  <div
                    className="card"
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 10,
                      maxHeight: '220px',
                      overflowY: 'auto',
                      padding: '0.25rem',
                    }}
                  >
                    {filteredSharedBeans.map((bean) => (
                      <button
                        key={bean.id}
                        type="button"
                        className="btn-secondary"
                        style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: '0.25rem' }}
                        disabled={submittingBeanId === bean.id || submittedBeanIds.includes(bean.id)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          void handleAddCommunityBean(bean);
                          setIsCommunityBeanDropdownOpen(false);
                        }}
                      >
                        {submittingBeanId === bean.id
                          ? 'Adding…'
                          : submittedBeanIds.includes(bean.id)
                            ? 'Already in your beans'
                            : `${bean.name}${bean.roaster ? ` • ${bean.roaster}` : ''}`}
                      </button>
                    ))}
                    {filteredSharedBeans.length === 0 && (
                      <div style={{ color: 'var(--text-muted)', padding: '0.5rem' }}>No matching beans.</div>
                    )}
                  </div>
                )}
              </div>
              {communityBeanMessage && (
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>{communityBeanMessage}</div>
              )}
              </div>
            </CollapsibleSection>
          )}
          <CollapsibleSection title={`Saved Beans (${filteredBeans.length}${beanQuery.trim() ? ` / ${coffees.length}` : ''})`}>
        <SearchFilter
          label="Search beans"
          placeholder="Search beans..."
          value={beanQuery}
          onChange={setBeanQuery}
          resultCount={filteredBeans.length}
          totalCount={coffees.length}
        />
        {coffees.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>No coffee beans saved yet.</div>
        ) : filteredBeans.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>No beans match your search.</div>
        ) : (
          filteredBeans.map((bean) => {
            const safeUrl = getSafeHttpUrl(bean.sourceUrl);
            return (
              <div
                key={bean.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '0.75rem',
                  padding: '0.65rem 0',
                  borderTop: '1px solid var(--border)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>
                    {bean.name} {bean.roaster ? `• ${bean.roaster}` : ''}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    {[
                      bean.roastLevel ? `Roast: ${formatRoastLevel(bean.roastLevel)}` : undefined,
                      bean.country,
                      ...(bean.region ?? []),
                      bean.process,
                      ...(bean.variety ?? []),
                    ].filter(Boolean).join(' • ')}
                  </div>
                  {bean.tastingNotes.length > 0 && (
                    <div style={{ marginTop: '0.35rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {bean.tastingNotes.map((note, index) => (
                        <span key={`${note}-${index}`} className="badge">{note}</span>
                      ))}
                    </div>
                  )}
                  {safeUrl && (
                    <div style={{ marginTop: '0.35rem', fontSize: '0.84rem' }}>
                      <a href={safeUrl} target="_blank" rel="noreferrer">Coffee link</a>
                    </div>
                  )}
                  {bean.personalNotes && (
                    <div style={{ marginTop: '0.35rem', fontSize: '0.84rem', color: 'var(--text-muted)', whiteSpace: 'pre-wrap' }}>
                      <strong>Personal notes:</strong> {bean.personalNotes}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => handleEditBean(bean)}
                    aria-label={`Edit ${bean.name}`}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      if (editingBean?.id === bean.id) handleCancelEdit();
                      void onDeleteCoffee(bean.id);
                    }}
                    aria-label={`Delete ${bean.name}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })
        )}
          </CollapsibleSection>

          <CollapsibleSection
            title={
              <>
                <CoffeeBeanIcon size={18} />
                <span>{editingBean ? 'Edit Coffee Bean' : 'Add Coffee Bean'}</span>
              </>
            }
            expanded={isBeanFormExpanded}
            onExpandedChange={setIsBeanFormExpanded}
          >
          <form onSubmit={handleAddBean} ref={beanFormRef}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
              <label style={{ fontWeight: 600 }}>
                Coffee Name *
                <input
                  type="text"
                  required
                  placeholder="e.g. Ethiopia Guji"
                  className="input-field"
                  value={beanName}
                  onChange={(e) => setBeanName(e.target.value)}
                />
              </label>

              <label style={{ fontWeight: 600 }}>
                Roaster *
                <input
                  type="text"
                  placeholder="e.g. Sey Coffee"
                  className="input-field"
                  value={roaster}
                  onChange={(e) => setRoaster(e.target.value)}
                />
              </label>

              <label style={{ fontWeight: 600 }}>
                Roast Level *
                <select
                  className="input-field"
                  value={roastLevel}
                  onChange={(e) => setRoastLevel(e.target.value as RoastLevel)}
                >
                  {ROAST_LEVEL_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>

              <ComboboxInput
                label="Process"
                value={process}
                options={processOptions}
                onChange={setProcess}
                placeholder="e.g. Washed, Natural"
              />

              <ComboboxInput
                label="Country"
                value={country}
                options={countryOptions}
                onChange={setCountry}
                placeholder="e.g. Ethiopia"
              />

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <span style={{ fontWeight: 600 }}>Region</span>
                  <button type="button" className="btn-secondary" onClick={() => addBeanValue(setRegions)}
                    disabled={regions.length >= MAX_BEAN_VALUES}>
                    <Plus size={16} />
                    <span>Add region</span>
                  </button>
                </div>
                <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.4rem' }}>
                  {regions.map((field, index) => (
                    <div key={field.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <ComboboxInput
                        label={`Region ${index + 1}`}
                        value={field.value}
                        options={regionOptions}
                        onChange={(value) => updateBeanValue(setRegions, field.id, value)}
                        placeholder="e.g. Guji"
                      />
                      {regions.length > 1 && (
                        <button type="button" className="btn-secondary" aria-label={`Remove region ${index + 1}`}
                          onClick={() => removeBeanValue(setRegions, field.id)}>
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <span style={{ fontWeight: 600 }}>Variety</span>
                  <button type="button" className="btn-secondary" onClick={() => addBeanValue(setVarieties)}
                    disabled={varieties.length >= MAX_BEAN_VALUES}>
                    <Plus size={16} />
                    <span>Add variety</span>
                  </button>
                </div>
                <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.4rem' }}>
                  {varieties.map((field, index) => (
                    <div key={field.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <ComboboxInput
                        label={`Variety ${index + 1}`}
                        value={field.value}
                        options={varietyOptions}
                        onChange={(value) => updateBeanValue(setVarieties, field.id, value)}
                        placeholder="e.g. 74110, Gesha"
                      />
                      {varieties.length > 1 && (
                        <button type="button" className="btn-secondary" aria-label={`Remove variety ${index + 1}`}
                          onClick={() => removeBeanValue(setVarieties, field.id)}>
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ marginTop: '0.9rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 600 }}>Tasting Notes</span>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={addTastingNote}
                  disabled={tastingNotes.length >= MAX_TASTING_NOTES}
                >
                  <Plus size={16} />
                  <span>Add note</span>
                </button>
              </div>
              <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.4rem' }}>
                {tastingNotes.map((note, index) => (
                  <div key={note.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input
                      type="text"
                      className="input-field"
                      maxLength={60}
                      placeholder={index === 0 ? 'e.g. jasmine' : 'e.g. peach'}
                      aria-label={`Tasting note ${index + 1}`}
                      value={note.value}
                      onChange={(e) => updateTastingNote(note.id, e.target.value)}
                    />
                    {tastingNotes.length > MIN_TASTING_NOTES && (
                      <button
                        type="button"
                        className="btn-secondary"
                        aria-label={`Remove tasting note ${index + 1}`}
                        onClick={() => removeTastingNote(note.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: '0.4rem' }}>
                Add 2–5 tasting notes. For a community submission use "-" where a value is not known.
              </div>
            </div>

            <label style={{ display: 'block', fontWeight: 600, marginTop: '0.9rem' }}>
              Coffee Link
              <input
                type="url"
                placeholder="https://..."
                className="input-field"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
              />
            </label>

            <label style={{ display: 'block', fontWeight: 600, marginTop: '0.9rem' }}>
              Personal Notes
              <textarea
                className="input-field"
                rows={3}
                maxLength={1000}
                placeholder="Private notes about this coffee"
                value={personalNotes}
                onChange={(e) => setPersonalNotes(e.target.value)}
              />
            </label>

            {editingBean && (
              <p style={{ margin: '0 0 0.75rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Changes are saved to your beans only; the community listing is not updated.
              </p>
            )}

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.9rem' }}>
              <button type="submit" className="btn-primary" disabled={isSubmittingBean}>
                {editingBean ? (
                  <>
                    <Pencil size={18} />
                    <span>Save changes</span>
                  </>
                ) : (
                  <>
                    <Plus size={18} />
                    <span>Save Coffee</span>
                  </>
                )}
              </button>
              {editingBean && (
                <button type="button" className="btn-secondary" onClick={handleCancelEdit} disabled={isSubmittingBean}>
                  Cancel
                </button>
              )}
              {!editingBean && isCloudConfigured && (
                isSignedIn ? (
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={isSubmittingBean || !onSubmitCoffeeToCommunity}
                    onClick={() => void handleSubmitBeanToCommunity()}
                  >
                    <Send size={18} />
                    <span>{isSubmittingBean ? 'Submitting…' : 'Save & add to Community'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => onRequestSignIn?.()}
                  >
                    <LogIn size={18} />
                    <span>Sign in to submit</span>
                  </button>
                )
              )}
            </div>

            {beanActionMessage && (
              <div role="status" style={{ fontSize: '0.88rem', color: 'var(--accent)', marginTop: '0.5rem' }}>
                {beanActionMessage}
              </div>
            )}
          </form>
          </CollapsibleSection>
        </>
      )}

      {view === 'grinders' && (
        <>
          {isCloudConfigured && isSignedIn && (
            <div className="card" style={{ marginBottom: '0.75rem' }}>
              <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Community Grinders</div>
              <div style={{ position: 'relative', marginBottom: '0.5rem' }}>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Search community grinders..."
                  value={communityGrinderQuery}
                  onFocus={() => setIsCommunityDropdownOpen(true)}
                  onChange={(e) => {
                    setCommunityGrinderQuery(e.target.value);
                    setIsCommunityDropdownOpen(true);
                  }}
                  onBlur={() => setTimeout(() => setIsCommunityDropdownOpen(false), 150)}
                />
                {isCommunityDropdownOpen && (
                  <div
                    className="card"
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 10,
                      maxHeight: '220px',
                      overflowY: 'auto',
                      padding: '0.25rem',
                    }}
                  >
                    {filteredSharedGrinders.map((shared) => {
                      const alreadyExists = grinders.some((g) => grindersMatch(g, shared));
                      const isSubmitting = submittingGrinderId === shared.id;
                      const isSubmitted = submittedGrinderIds.includes(shared.id);
                      return (
                        <button
                          key={shared.id}
                          type="button"
                          className="btn-secondary"
                          style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: '0.25rem' }}
                          disabled={isSubmitting || isSubmitted || alreadyExists}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            void handleAddCommunityGrinder(shared);
                            setIsCommunityDropdownOpen(false);
                          }}
                        >
                          {isSubmitting
                            ? 'Adding…'
                            : isSubmitted || alreadyExists
                              ? 'Already in your grinders'
                              : `Add ${getGrinderDisplayName(shared)}`}
                        </button>
                      );
                    })}
                    {sharedGrinders.filter((shared) =>
                      getGrinderDisplayName(shared).toLowerCase().includes(communityGrinderQuery.toLowerCase())
                    ).length === 0 && (
                      <div style={{ color: 'var(--text-muted)', padding: '0.5rem' }}>No matching grinders.</div>
                    )}
                  </div>
                )}
              </div>
              {communityMessage && (
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>{communityMessage}</div>
              )}
            </div>
          )}

          <div className="card">
            <div style={{ fontWeight: 700, marginBottom: '0.6rem' }}>Your Grinders ({filteredGrinders.length}{grinderQuery.trim() ? ` / ${grinders.length}` : ''})</div>
            <SearchFilter
              label="Search grinders"
              placeholder="Search grinders..."
              value={grinderQuery}
              onChange={setGrinderQuery}
              resultCount={filteredGrinders.length}
              totalCount={grinders.length}
            />
            {grinderActionMessage && (
              <div role="status" style={{ fontSize: '0.88rem', color: 'var(--accent)', marginBottom: '0.5rem' }}>
                {grinderActionMessage}
              </div>
            )}
            {grinderActionError && (
              <p role="alert" style={{ color: 'var(--primary)', marginTop: 0 }}>{grinderActionError}</p>
            )}
            {grinders.length === 0 ? (
              <div style={{ color: 'var(--text-muted)' }}>No grinders saved yet.</div>
            ) : filteredGrinders.length === 0 ? (
              <div style={{ color: 'var(--text-muted)' }}>No grinders match your search.</div>
            ) : (
              filteredGrinders.map((g) => {
                const inCommunity = sharedGrinders.some((shared) => grindersMatch(g, shared));
                const isSubmitting = submittingGrinderId === g.id;
                const isSubmitted = submittedGrinderIds.includes(g.id);
                return (
                  <div
                    key={g.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.65rem 0',
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>
                        {getGrinderDisplayName(g)} <span className="badge">{g.type === 'hand' ? 'Hand' : 'Electric'}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end' }}>
                      {inCommunity ? (
                        <span className="badge">In Community</span>
                      ) : isCloudConfigured ? (
                        isSignedIn ? (
                          onSubmitGrinderToCommunity ? (
                            <button
                              type="button"
                              className="btn-secondary"
                              disabled={isSubmitting || isSubmitted}
                              onClick={() => void handleSubmitGrinderToCommunity(g)}
                              aria-label={`Submit ${getGrinderDisplayName(g)} to community`}
                            >
                              <Send size={16} />
                              <span>{isSubmitting ? 'Submitting…' : isSubmitted ? 'Pending review' : 'Submit to Community'}</span>
                            </button>
                          ) : null
                        ) : (
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => onRequestSignIn?.()}
                          >
                            <LogIn size={16} />
                            <span>Sign in to submit</span>
                          </button>
                        )
                      ) : null}
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => void onDeleteGrinder(g.id)}
                        aria-label={`Delete ${g.name}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form className="card" onSubmit={handleAddGrinder}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, marginBottom: '0.75rem' }}>
              <Cog size={18} />
              <span>Add Grinder</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
              <label style={{ fontWeight: 600 }}>
                Brand *
                <input
                  type="text"
                  required
                  placeholder="e.g. 1Zpresso"
                  className="input-field"
                  value={grinderBrand}
                  onChange={(e) => setGrinderBrand(e.target.value)}
                />
              </label>

              <label style={{ fontWeight: 600 }}>
                Exact Model *
                <input
                  type="text"
                  required
                  placeholder="e.g. K-Ultra"
                  className="input-field"
                  value={grinderModel}
                  onChange={(e) => setGrinderModel(e.target.value)}
                />
              </label>

              <label style={{ fontWeight: 600 }}>
                Type
                <select
                  className="input-field"
                  value={grinderType}
                  onChange={(e) => setGrinderType(e.target.value as 'hand' | 'electric')}
                >
                  <option value="hand">Hand Grinder</option>
                  <option value="electric">Electric Grinder</option>
                </select>
              </label>

            </div>

            <button type="submit" className="btn-primary" style={{ marginTop: '0.9rem' }}>
              <Plus size={18} />
              <span>Save Grinder</span>
            </button>
          </form>
        </>
      )}
    </div>
  );
}

type CatalogSectionProps = Omit<CatalogViewProps, 'view'>;

export function BeansView(props: CatalogSectionProps) {
  return <CatalogView {...props} view="beans" />;
}

export function GrindersView(props: CatalogSectionProps) {
  return <CatalogView {...props} view="grinders" />;
}