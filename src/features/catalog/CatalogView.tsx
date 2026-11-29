import { useState, type FormEvent } from 'react';
import { Cog, Plus, Trash2 } from 'lucide-react';
import { getGrinderDisplayName } from '../../domain/grinders';
import type { BrewMethodId, CoffeeBean, Grinder, RoastLevel } from '../../domain/types';
import { DEFAULT_BREW_METHODS } from '../../domain/brewMethods';
import type { SharedBrewMethod, SharedGrinder } from '../../domain/communityCatalog';
import { CoffeeBeanIcon } from '../../ui/CoffeeBeanIcon';

interface CatalogViewProps {
  view: 'beans' | 'grinders';
  coffees: CoffeeBean[];
  grinders: Grinder[];
  brewMethods?: SharedBrewMethod[];
  sharedGrinders?: SharedGrinder[];
  onSaveCoffee: (bean: CoffeeBean) => Promise<void>;
  onDeleteCoffee: (id: string) => Promise<void>;
  onSaveGrinder: (grinder: Grinder) => Promise<void>;
  onDeleteGrinder: (id: string) => Promise<void>;
}

function CatalogView({
  view,
  coffees,
  grinders,
  brewMethods = DEFAULT_BREW_METHODS,
  sharedGrinders = [],
  onSaveCoffee,
  onDeleteCoffee,
  onSaveGrinder,
  onDeleteGrinder,
}: CatalogViewProps) {
  const [grinderBrand, setGrinderBrand] = useState('');
  const [grinderModel, setGrinderModel] = useState('');
  const [grinderType, setGrinderType] = useState<'hand' | 'electric'>('hand');

  const [communityGrinderQuery, setCommunityGrinderQuery] = useState('');
  const [selectedCommunityGrinderId, setSelectedCommunityGrinderId] = useState('');
  const [isCommunityDropdownOpen, setIsCommunityDropdownOpen] = useState(false);
  const [communityMessage, setCommunityMessage] = useState('');

  const [formError, setFormError] = useState('');

  const [beanName, setBeanName] = useState('');
  const [roaster, setRoaster] = useState('');
  const [roastLevel, setRoastLevel] = useState<RoastLevel>('light');
  const [method, setMethod] = useState<BrewMethodId>('v60');
  const [process, setProcess] = useState('');
  const [variety, setVariety] = useState('');
  const [notesRaw, setNotesRaw] = useState('');
  const [country, setCountry] = useState('');
  const [continent, setContinent] = useState('');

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

  const handleAddBean = async (e: FormEvent) => {
    e.preventDefault();
    if (!beanName.trim()) return;

    const tastingNotes = notesRaw
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean);

    try {
      await onSaveCoffee({
        id: crypto.randomUUID(),
        name: beanName.trim(),
        roaster: roaster.trim() || undefined,
        roastLevel,
        method,
        process: process.trim() || undefined,
        variety: variety.trim() || undefined,
        tastingNotes,
        country: country.trim() || undefined,
        continent: continent.trim() || undefined,
        createdAt: new Date().toISOString(),
      });

      setBeanName('');
      setRoaster('');
      setProcess('');
      setVariety('');
      setNotesRaw('');
      setCountry('');
      setContinent('');
      setFormError('');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not save coffee bean.');
    }
  };

  return (
    <div>
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>{view === 'beans' ? 'Beans' : 'Grinders'}</h1>
      {formError && <p role="alert" style={{ color: 'var(--primary)' }}>{formError}</p>}

      {view === 'beans' && (
        <>
          <form className="card" onSubmit={handleAddBean}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, marginBottom: '0.75rem' }}>
          <CoffeeBeanIcon size={18} />
          <span>Add Coffee Bean</span>
        </div>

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
            Roaster
            <input
              type="text"
              placeholder="e.g. Sey Coffee"
              className="input-field"
              value={roaster}
              onChange={(e) => setRoaster(e.target.value)}
            />
          </label>

          <label style={{ fontWeight: 600 }}>
            Roast Level
            <select
              className="input-field"
              value={roastLevel}
              onChange={(e) => setRoastLevel(e.target.value as RoastLevel)}
            >
              <option value="light">Light</option>
              <option value="medium-light">Medium-Light</option>
              <option value="medium">Medium</option>
              <option value="medium-dark">Medium-Dark</option>
              <option value="dark">Dark</option>
            </select>
          </label>

          <label style={{ fontWeight: 600 }}>
            Recommended Method
            <select
              className="input-field"
              value={method}
              onChange={(e) => setMethod(e.target.value as BrewMethodId)}
            >
              {brewMethods.map((brewMethod) => (
                <option key={brewMethod.id} value={brewMethod.id}>{brewMethod.name}</option>
              ))}
            </select>
          </label>

          <label style={{ fontWeight: 600 }}>
            Process
            <input
              type="text"
              placeholder="e.g. Washed, Natural"
              className="input-field"
              value={process}
              onChange={(e) => setProcess(e.target.value)}
            />
          </label>

          <label style={{ fontWeight: 600 }}>
            Variety
            <input
              type="text"
              placeholder="e.g. 74110, Gesha"
              className="input-field"
              value={variety}
              onChange={(e) => setVariety(e.target.value)}
            />
          </label>

          <label style={{ fontWeight: 600 }}>
            Country
            <input
              type="text"
              placeholder="e.g. Ethiopia"
              className="input-field"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            />
          </label>

          <label style={{ fontWeight: 600 }}>
            Continent
            <input
              type="text"
              placeholder="e.g. Africa"
              className="input-field"
              value={continent}
              onChange={(e) => setContinent(e.target.value)}
            />
          </label>
        </div>

        <label style={{ display: 'block', fontWeight: 600, marginTop: '0.75rem' }}>
          Tasting Notes (comma-separated)
          <input
            type="text"
            placeholder="e.g. jasmine, peach, bergamot"
            className="input-field"
            value={notesRaw}
            onChange={(e) => setNotesRaw(e.target.value)}
          />
        </label>

        <button type="submit" className="btn-primary" style={{ marginTop: '0.9rem' }}>
          <Plus size={18} />
          <span>Save Coffee</span>
        </button>
      </form>

      <div className="card">
        <div style={{ fontWeight: 700, marginBottom: '0.6rem' }}>Saved Beans ({coffees.length})</div>
        {coffees.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>No coffee beans saved yet.</div>
        ) : (
          coffees.map((bean) => (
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
                  {[bean.country, bean.process, bean.variety].filter(Boolean).join(' • ')}
                </div>
                {bean.tastingNotes.length > 0 && (
                  <div style={{ marginTop: '0.35rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    {bean.tastingNotes.map((note) => (
                      <span key={note} className="badge">{note}</span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void onDeleteCoffee(bean.id)}
                aria-label={`Delete ${bean.name}`}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))
        )}
          </div>
        </>
      )}

      {view === 'grinders' && (
        <>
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

      {view === 'grinders' && sharedGrinders.length > 0 && (
        <div className="card" style={{ marginBottom: '0.75rem' }}>
          <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Community grinders</div>
          <div style={{ position: 'relative', marginBottom: '0.5rem' }}>
            <input
              type="text"
              className="input-field"
              placeholder="Search community grinders..."
              value={communityGrinderQuery}
              onFocus={() => setIsCommunityDropdownOpen(true)}
              onChange={(e) => {
                setCommunityGrinderQuery(e.target.value);
                setSelectedCommunityGrinderId('');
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
                {sharedGrinders
                  .filter((shared) =>
                    getGrinderDisplayName(shared).toLowerCase().includes(communityGrinderQuery.toLowerCase())
                  )
                  .map((shared) => (
                    <button
                      key={shared.id}
                      type="button"
                      className="btn-secondary"
                      style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: '0.25rem' }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSelectedCommunityGrinderId(shared.id);
                        setCommunityGrinderQuery(getGrinderDisplayName(shared));
                        setIsCommunityDropdownOpen(false);
                        setCommunityMessage('');
                      }}
                    >
                      {getGrinderDisplayName(shared)} ({shared.type})
                    </button>
                  ))}
                {sharedGrinders.filter((shared) =>
                  getGrinderDisplayName(shared).toLowerCase().includes(communityGrinderQuery.toLowerCase())
                ).length === 0 && (
                  <div style={{ color: 'var(--text-muted)', padding: '0.5rem' }}>No matching grinders.</div>
                )}
              </div>
            )}
          </div>
          {selectedCommunityGrinderId && (
            <button
              type="button"
              className="btn-primary"
              onClick={async () => {
                const selected = sharedGrinders.find((g) => g.id === selectedCommunityGrinderId);
                if (!selected) return;
                const alreadyExists = grinders.some(
                  (g) =>
                    (g.brand ?? '').toLowerCase() === selected.brand.toLowerCase() &&
                    (g.model ?? '').toLowerCase() === selected.model.toLowerCase()
                );
                if (alreadyExists) {
                  setCommunityMessage('This grinder is already in your list.');
                  return;
                }
                try {
                  await onSaveGrinder({
                    id: crypto.randomUUID(),
                    name: `${selected.brand} ${selected.model}`,
                    brand: selected.brand,
                    model: selected.model,
                    type: selected.type,
                    createdAt: new Date().toISOString(),
                  });
                  setCommunityMessage('Community grinder added to your grinders.');
                  setSelectedCommunityGrinderId('');
                  setCommunityGrinderQuery('');
                } catch (error) {
                  setCommunityMessage(error instanceof Error ? error.message : 'Could not add grinder.');
                }
              }}
            >
              Add to my grinders
            </button>
          )}
          {communityMessage && (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>{communityMessage}</div>
          )}
        </div>
      )}

      <div className="card">
        <div style={{ fontWeight: 700, marginBottom: '0.6rem' }}>Your Grinders ({grinders.length})</div>
        {grinders.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>No grinders saved yet.</div>
        ) : (
          grinders.map((g) => (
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
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void onDeleteGrinder(g.id)}
                aria-label={`Delete ${g.name}`}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))
        )}
          </div>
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