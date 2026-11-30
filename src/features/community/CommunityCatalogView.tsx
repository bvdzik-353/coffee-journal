import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { Pencil } from 'lucide-react';
import type {
  CommunityCatalogEntry,
  CommunityCatalogKind,
  CommunityCatalogSubmission,
} from '../../domain/communityCatalog';
import { getCatalogEntryLabel, toSharedRecipes } from '../../domain/communityCatalog';
import { DEFAULT_BREW_METHODS } from '../../domain/brewMethods';
import {
  getCommunityCatalog,
  getMyCatalogSubmissions,
  getCommunityCoffeeAverage,
  submitCommunityCatalogItem,
  submitCommunityCoffeeRating,
} from '../../storage/communityCatalogRepository';
import { supabase } from '../../storage/supabaseClient';

interface CommunityCatalogViewProps {
  user: User | null;
}

const EMPTY_FIELDS = {
  name: '',
  brand: '',
  model: '',
  type: 'hand' as 'hand' | 'electric',
  methodKey: '',
  description: '',
  roaster: '',
  country: '',
  variety: '',
  process: '',
  sourceUrl: '',
};

function toMethodKey(name: string): string {
  return name.trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function entryPayloadToFields(entry: CommunityCatalogEntry) {
  return {
    ...EMPTY_FIELDS,
    name: typeof entry.payload.name === 'string' ? entry.payload.name : '',
    brand: typeof entry.payload.brand === 'string' ? entry.payload.brand : '',
    model: typeof entry.payload.model === 'string' ? entry.payload.model : '',
    type: entry.payload.type === 'electric' ? 'electric' as const : 'hand' as const,
    methodKey: typeof entry.payload.method_key === 'string' ? entry.payload.method_key : '',
    description: typeof entry.payload.description === 'string' ? entry.payload.description : '',
    roaster: typeof entry.payload.roaster === 'string' ? entry.payload.roaster : '',
    country: typeof entry.payload.country === 'string' ? entry.payload.country : '',
    variety: typeof entry.payload.variety === 'string' ? entry.payload.variety : '',
    process: typeof entry.payload.process === 'string' ? entry.payload.process : '',
    sourceUrl: typeof entry.payload.source_url === 'string' ? entry.payload.source_url : '',
  };
}

function submissionStatusLabel(submission: CommunityCatalogSubmission): string {
  if (submission.status === 'pending') return 'Waiting for review';
  if (submission.status === 'approved') return 'Approved';
  return submission.review_note ? `Rejected: ${submission.review_note}` : 'Rejected';
}

export function CommunityCatalogView({ user }: CommunityCatalogViewProps) {
  const [entries, setEntries] = useState<CommunityCatalogEntry[]>([]);
  const [submissions, setSubmissions] = useState<CommunityCatalogSubmission[]>([]);
  const [kind, setKind] = useState<CommunityCatalogKind>('grinder');
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [targetEntryId, setTargetEntryId] = useState<string | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);
  const [coffeeAverages, setCoffeeAverages] = useState<Record<string, number>>({});
  const [ratingDrafts, setRatingDrafts] = useState<Record<string, { rating: string; note: string }>>({});

  const refresh = useCallback(async () => {
    const client = supabase;
    if (!client) return;
    try {
      const [catalog, mySubmissions] = await Promise.all([
        getCommunityCatalog(client),
        user ? getMyCatalogSubmissions(client) : Promise.resolve([]),
      ]);
      setEntries(catalog);
      setSubmissions(mySubmissions);
      setErrorMessage('');
      const averages: Record<string, number> = {};
      await Promise.all(
        catalog.filter((entry) => entry.kind === 'coffee_bean').map(async (entry) => {
          averages[entry.id] = (await getCommunityCoffeeAverage(client, entry.id)) ?? 0;
        })
      );
      setCoffeeAverages(averages);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load the community catalog.');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !user) return;

    let payload: Record<string, unknown>;
    if (kind === 'grinder') {
      payload = { brand: fields.brand.trim(), model: fields.model.trim(), type: fields.type };
    } else if (kind === 'brew_method') {
      const methodKey = fields.methodKey.trim() || toMethodKey(fields.name);
      payload = { name: fields.name.trim(), method_key: methodKey, description: fields.description.trim() || undefined };
    } else {
      const existingPayload = targetEntryId
        ? entries.find((entry) => entry.id === targetEntryId)?.payload
        : undefined;
      payload = {
        ...existingPayload,
        name: fields.name.trim(),
        roaster: fields.roaster.trim() || undefined,
        country: fields.country.trim() || undefined,
        variety: fields.variety.trim() || undefined,
        process: fields.process.trim() || undefined,
        source_url: fields.sourceUrl.trim() || undefined,
      };
    }

    setIsSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await submitCommunityCatalogItem(supabase, kind, payload, targetEntryId);
      setStatusMessage('Submitted for review. It will become public after approval.');
      setFields(EMPTY_FIELDS);
      setTargetEntryId(undefined);
      await refresh();
      window.dispatchEvent(new Event('coffee-journal-community-updated'));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not submit this catalog entry.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (entry: CommunityCatalogEntry) => {
    if (!user) return;
    setKind(entry.kind);
    setFields(entryPayloadToFields(entry));
    setTargetEntryId(entry.id);
    setStatusMessage('');
    setErrorMessage('');
  };

  const handleRateCoffee = async (entry: CommunityCatalogEntry) => {
    if (!supabase) return;
    const draft = ratingDrafts[entry.id];
    const rating = Number(draft?.rating);
    if (!draft || !Number.isFinite(rating) || rating < 1 || rating > 5) {
      setErrorMessage('Choose a rating between 1 and 5.');
      return;
    }
    setIsSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await submitCommunityCoffeeRating(supabase, entry.id, rating, draft.note.trim() || undefined);
      setStatusMessage('Your rating was submitted.');
      setRatingDrafts((current) => ({ ...current, [entry.id]: { rating: '', note: '' } }));
      await refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not submit the rating.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!supabase) {
    return <div className="card">Community catalogs require cloud configuration.</div>;
  }

  return (
    <div>
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Community Catalog</h1>
      {user ? (
        <form className="card" onSubmit={(event) => void handleSubmit(event)}>
          <div style={{ fontWeight: 700, marginBottom: '0.65rem' }}>
            {targetEntryId ? 'Suggest an edit' : 'Submit a catalog entry'}
          </div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.65rem' }}>
            Catalog type
            <select
              className="input-field"
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as CommunityCatalogKind);
                setFields(EMPTY_FIELDS);
                setTargetEntryId(undefined);
              }}
            >
              <option value="grinder">Grinder</option>
              <option value="brew_method">Brew Method</option>
              <option value="coffee_bean">Coffee / Bean</option>
            </select>
          </label>

          {kind === 'grinder' ? (
            <div className="recipe-form-grid">
              <label>
                Brand *
                <input className="input-field" required maxLength={100} value={fields.brand}
                  onChange={(event) => setFields((current) => ({ ...current, brand: event.target.value }))} />
              </label>
              <label>
                Model *
                <input className="input-field" required maxLength={100} value={fields.model}
                  onChange={(event) => setFields((current) => ({ ...current, model: event.target.value }))} />
              </label>
              <label>
                Type *
                <select className="input-field" value={fields.type}
                  onChange={(event) => setFields((current) => ({ ...current, type: event.target.value as 'hand' | 'electric' }))}>
                  <option value="hand">Hand</option>
                  <option value="electric">Electric</option>
                </select>
              </label>
            </div>
          ) : (
            <div className="recipe-form-grid">
              <label>
                {kind === 'coffee_bean' ? 'Coffee / product name' : 'Method name'} *
                <input className="input-field" required maxLength={120} value={fields.name}
                  onChange={(event) => setFields((current) => ({ ...current, name: event.target.value }))} />
              </label>
              {kind === 'brew_method' ? (
                <label>
                  Method key (optional)
                  <input className="input-field" maxLength={80} value={fields.methodKey}
                    onChange={(event) => setFields((current) => ({ ...current, methodKey: event.target.value }))} />
                </label>
              ) : (
                <>
                  <label>
                    Roaster
                    <input className="input-field" maxLength={120} value={fields.roaster}
                      onChange={(event) => setFields((current) => ({ ...current, roaster: event.target.value }))} />
                  </label>
                  <label>
                    Country
                    <input className="input-field" maxLength={100} value={fields.country}
                      onChange={(event) => setFields((current) => ({ ...current, country: event.target.value }))} />
                  </label>
                  <label>
                    Variety
                    <input className="input-field" maxLength={120} value={fields.variety}
                      onChange={(event) => setFields((current) => ({ ...current, variety: event.target.value }))} />
                  </label>
                  <label>
                    Process
                    <input className="input-field" maxLength={120} value={fields.process}
                      onChange={(event) => setFields((current) => ({ ...current, process: event.target.value }))} />
                  </label>
                  <label>
                    Public source URL
                    <input className="input-field" type="url" maxLength={500} value={fields.sourceUrl}
                      onChange={(event) => setFields((current) => ({ ...current, sourceUrl: event.target.value }))} />
                  </label>
                </>
              )}
              {kind === 'brew_method' && (
                <label className="recipe-step-tip">
                  Description
                  <input className="input-field" maxLength={500} value={fields.description}
                    onChange={(event) => setFields((current) => ({ ...current, description: event.target.value }))} />
                </label>
              )}
            </div>
          )}
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
            <button type="submit" className="btn-primary" disabled={isSaving}>
              {isSaving ? 'Submitting…' : 'Submit for review'}
            </button>
            {targetEntryId && (
              <button type="button" className="btn-secondary" onClick={() => {
                setFields(EMPTY_FIELDS);
                setTargetEntryId(undefined);
              }}>
                Cancel edit
              </button>
            )}
          </div>
          <p style={{ marginBottom: 0, color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            Submissions and edits are reviewed before appearing publicly. Do not include personal notes or inventory details.
          </p>
        </form>
      ) : (
        <p className="card">Browse the catalog below. Sign in from Home to submit entries or suggest edits.</p>
      )}

      <section className="card">
        <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Approved entries ({entries.length})</h2>
        {isLoading ? <p role="status">Loading catalog…</p> : entries.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No community entries have been approved yet.</p>
        ) : entries.map((entry) => (
          <article className="recipe-list-item" key={entry.id}>
            <div>
              <strong>{getCatalogEntryLabel(entry)}</strong>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                {entry.kind.replace('_', ' ')}
                {entry.kind === 'grinder' && typeof entry.payload.type === 'string' ? ` · ${entry.payload.type}` : ''}
                {entry.kind === 'coffee_bean' && typeof entry.payload.roaster === 'string' ? ` · ${entry.payload.roaster}` : ''}
              </div>
              {entry.kind === 'coffee_bean' && (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  {[
                    typeof entry.payload.roast_level === 'string' ? `Roast: ${entry.payload.roast_level}` : undefined,
                    typeof entry.payload.country === 'string' ? entry.payload.country : undefined,
                    typeof entry.payload.region === 'string' ? entry.payload.region : undefined,
                    typeof entry.payload.process === 'string' ? entry.payload.process : undefined,
                    typeof entry.payload.variety === 'string' ? entry.payload.variety : undefined,
                  ].filter(Boolean).join(' · ')}
                </div>
              )}
              {entry.kind === 'coffee_bean' && Array.isArray(entry.payload.tasting_notes) && (
                <div style={{ marginTop: '0.3rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {entry.payload.tasting_notes
                    .filter((note): note is string => typeof note === 'string')
                    .map((note, index) => (
                      <span className="badge" key={`${note}-${index}`}>{note}</span>
                    ))}
                </div>
              )}
            </div>
            {user && (
              <button type="button" className="btn-secondary" onClick={() => handleEdit(entry)}
                aria-label={`Suggest an edit to ${getCatalogEntryLabel(entry)}`}>
                <Pencil size={16} />
              </button>
            )}
            {entry.kind === 'recipe' && (
              <button type="button" className="btn-secondary" onClick={() => setExpandedEntryId((current) => (current === entry.id ? null : entry.id))} aria-expanded={expandedEntryId === entry.id}>
                {expandedEntryId === entry.id ? 'Hide recipe details' : 'Recipe details'}
              </button>
            )}
            {entry.kind === 'recipe' && expandedEntryId === entry.id ? (
              <div style={{ marginTop: '0.5rem' }}>
                {(() => {
                  const recipe = toSharedRecipes([entry])[0];
                  if (!recipe) {
                    return <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>This entry could not be loaded.</p>;
                  }
                  return (
                    <div className="recipe-step" style={{ padding: '0.75rem' }}>
                      <div><strong>Name:</strong> {recipe.name}</div>
                      {recipe.author ? <div><strong>Author:</strong> {recipe.author}</div> : null}
                      <div><strong>Method:</strong> {DEFAULT_BREW_METHODS.find((method) => method.id === recipe.method)?.name ?? recipe.method}</div>
                      <div><strong>Coffee / Water:</strong> {recipe.baseCoffeeGrams} g / {recipe.baseWaterGrams} g</div>
                      {recipe.waterTempC !== undefined && recipe.waterTempC !== null ? <div><strong>Temperature:</strong> {recipe.waterTempC} °C</div> : null}
                      <div style={{ marginTop: '0.5rem', fontWeight: 600 }}>Steps</div>
                      <ol style={{ margin: '0.25rem 0 0 1.25rem', padding: 0 }}>
                        {recipe.steps.map((step) => (
                          <li key={step.id} style={{ marginBottom: '0.35rem' }}>
                            <strong>{step.label}</strong>
                            {' — '}
                            {step.durationSec} s, {step.targetWaterGrams} g water
                            {step.pourDurationSec !== undefined ? `, pour ${step.pourDurationSec} s` : ''}
                            {step.tip ? ` — ${step.tip}` : ''}
                          </li>
                        ))}
                      </ol>
                    </div>
                  );
                })()}
              </div>
            ) : null}
            {entry.kind === 'coffee_bean' && coffeeAverages[entry.id] ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: '0.35rem' }}>
                Average rating: {coffeeAverages[entry.id]}/5
              </div>
            ) : null}
            {user && entry.kind === 'coffee_bean' && (
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', marginTop: '0.35rem' }}>
                <input
                  className="input-field"
                  type="number"
                  min={1}
                  max={5}
                  step={1}
                  value={ratingDrafts[entry.id]?.rating ?? ''}
                  onChange={(event) => setRatingDrafts((current) => ({ ...current, [entry.id]: { rating: event.target.value, note: current[entry.id]?.note ?? '' } }))}
                  aria-label={`Rating for ${getCatalogEntryLabel(entry)}`}
                />
                <input
                  className="input-field"
                  value={ratingDrafts[entry.id]?.note ?? ''}
                  onChange={(event) => setRatingDrafts((current) => ({ ...current, [entry.id]: { rating: current[entry.id]?.rating ?? '', note: event.target.value } }))}
                  placeholder="Note (optional)"
                  aria-label={`Rating note for ${getCatalogEntryLabel(entry)}`}
                />
                <button type="button" className="btn-secondary" disabled={isSaving} onClick={() => void handleRateCoffee(entry)}>
                  Submit rating
                </button>
              </div>
            )}
          </article>
        ))}
      </section>

      {user && (
        <section className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>My submissions ({submissions.length})</h2>
          {submissions.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>You have not submitted any entries.</p>
          ) : submissions.map((submission) => (
            <article className="recipe-list-item" key={submission.id}>
              <div>
                <strong>{getCatalogEntryLabel({
                  id: submission.id,
                  kind: submission.kind,
                  payload: submission.payload,
                  created_at: submission.created_at,
                  updated_at: submission.created_at,
                })}</strong>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  {submission.kind.replace('_', ' ')} · {submissionStatusLabel(submission)}
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {errorMessage && <p role="alert" style={{ color: 'var(--primary)' }}>{errorMessage}</p>}
      {statusMessage && <p role="status" style={{ color: 'var(--accent)' }}>{statusMessage}</p>}
    </div>
  );
}
