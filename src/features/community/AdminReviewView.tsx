import { useCallback, useEffect, useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type {
  CommunityCatalogEntry,
  CommunityCatalogKind,
  CommunityCatalogSubmission,
  CommunityDiscussion,
  CommunityDiscussionReply,
} from '../../domain/communityCatalog';
import { getCatalogEntryLabel } from '../../domain/communityCatalog';
import { DEFAULT_BREW_METHODS } from '../../domain/brewMethods';
import { normalizeStringList, ROAST_LEVEL_OPTIONS } from '../../domain/coffeeBean';
import {
  BREW_PHASES,
  isBrewPhase,
  type BrewMethodId,
  type BrewPhase,
} from '../../domain/types';
import {
  adminDeleteCommunityDiscussion,
  adminDeleteCommunityDiscussionReply,
  adminDeleteCommunityEntry,
  adminUpdateCommunityBean,
  adminUpdateCommunityEntry,
  adminUpdateCommunityMethod,
  getCommunityCatalog,
  getDiscussion,
  getDiscussions,
  getPendingCatalogSubmissions,
  reviewCommunityCatalogSubmission,
} from '../../storage/communityCatalogRepository';
import { supabase } from '../../storage/supabaseClient';
import { CollapsibleSection } from '../../ui/CollapsibleSection';
import { SearchFilter } from '../../ui/SearchFilter';
import { matchesQuery } from '../../domain/textSearch';

interface AdminRecipeStepForm {
  id: string;
  phase: BrewPhase;
  durationSec: string;
  targetWaterGrams: string;
  tip: string;
  originalStep?: Record<string, unknown>;
}

type WaterTemperatureMode = 'single' | 'range';
type PublishedContentFilter = 'all' | CommunityCatalogKind | 'discussions';

function isRestPhase(phase: BrewPhase): boolean {
  return phase === 'Wait' || phase === 'Drawdown';
}

function phaseFromLabel(label: string): BrewPhase | undefined {
  return BREW_PHASES.find((phase) => phase.toLowerCase() === label.trim().toLowerCase());
}

function payloadSearchText(payload: Record<string, unknown>): string {
  return Object.values(payload)
    .flatMap((value) => (typeof value === 'string' ? value : Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []))
    .join(' ');
}

function createAdminStep(targetWaterGrams = '250', phase: BrewPhase = 'Bloom'): AdminRecipeStepForm {
  return {
    id: crypto.randomUUID(),
    phase,
    durationSec: '30',
    targetWaterGrams,
    tip: '',
  };
}

export function AdminReviewView() {
  const [submissions, setSubmissions] = useState<CommunityCatalogSubmission[]>([]);
  const [entries, setEntries] = useState<CommunityCatalogEntry[]>([]);
  const [discussions, setDiscussions] = useState<CommunityDiscussion[]>([]);
  const [repliesByDiscussion, setRepliesByDiscussion] = useState<Record<string, CommunityDiscussionReply[]>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [busySubmissionId, setBusySubmissionId] = useState('');
  const [busyEntryId, setBusyEntryId] = useState('');
  const [isSavingEntry, setIsSavingEntry] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [submissionQuery, setSubmissionQuery] = useState('');
  const [entryQuery, setEntryQuery] = useState('');
  const [discussionQuery, setDiscussionQuery] = useState('');
  const [publishedContentFilter, setPublishedContentFilter] = useState<PublishedContentFilter>('all');
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editKind, setEditKind] = useState<'recipe' | 'brew_method' | 'coffee_bean' | null>(null);
  const [editName, setEditName] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editMethod, setEditMethod] = useState<BrewMethodId>('v60');
  const [editCoffeeGrams, setEditCoffeeGrams] = useState('15');
  const [editWaterGrams, setEditWaterGrams] = useState('250');
  const [editWaterTempC, setEditWaterTempC] = useState('');
  const [editWaterTemperatureMode, setEditWaterTemperatureMode] = useState<WaterTemperatureMode>('single');
  const [editWaterTempRangeMinC, setEditWaterTempRangeMinC] = useState('');
  const [editWaterTempRangeMaxC, setEditWaterTempRangeMaxC] = useState('');
  const [editSteps, setEditSteps] = useState<AdminRecipeStepForm[]>([]);
  const [editMethodName, setEditMethodName] = useState('');
  const [editMethodKey, setEditMethodKey] = useState('');
  const [editMethodDescription, setEditMethodDescription] = useState('');
  const [editBeanName, setEditBeanName] = useState('');
  const [editBeanRoaster, setEditBeanRoaster] = useState('');
  const [editBeanRoastLevel, setEditBeanRoastLevel] = useState('light');
  const [editBeanCountry, setEditBeanCountry] = useState('');
  const [editBeanRegion, setEditBeanRegion] = useState('');
  const [editBeanVariety, setEditBeanVariety] = useState('');
  const [editBeanProcess, setEditBeanProcess] = useState('');
  const [editBeanTastingNotes, setEditBeanTastingNotes] = useState('');
  const [editBeanSourceUrl, setEditBeanSourceUrl] = useState('');

  const refresh = useCallback(async () => {
    const client = supabase;
    if (!client) return;
    try {
      const [pending, catalog, discussionList] = await Promise.all([
        getPendingCatalogSubmissions(client),
        getCommunityCatalog(client),
        getDiscussions(client),
      ]);
      setSubmissions(pending);
      setEntries(catalog);
      setDiscussions(discussionList);
      const replies: Record<string, CommunityDiscussionReply[]> = {};
      await Promise.all(
        discussionList.map(async (discussion) => {
          const { replies: loaded } = await getDiscussion(client, discussion.id);
          replies[discussion.id] = loaded;
        })
      );
      setRepliesByDiscussion(replies);
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load pending submissions.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  const handleReview = async (submission: CommunityCatalogSubmission, decision: 'approved' | 'rejected') => {
    if (!supabase) return;
    const note = notes[submission.id]?.trim() ?? '';
    if (decision === 'rejected' && !note) {
      setErrorMessage('Add a reason before rejecting a submission.');
      return;
    }

    setBusySubmissionId(submission.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await reviewCommunityCatalogSubmission(supabase, submission.id, decision, note);
      setStatusMessage(decision === 'approved' ? 'Entry approved and published.' : 'Submission rejected.');
      await refresh();
      window.dispatchEvent(new Event('coffee-journal-community-updated'));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not review the submission.');
    } finally {
      setBusySubmissionId('');
    }
  };

  const startEdit = (entry: CommunityCatalogEntry) => {
    const payload = entry.payload as Record<string, unknown>;
    if (entry.kind === 'brew_method') {
      setEditingEntryId(entry.id);
      setEditKind('brew_method');
      setEditMethodName(typeof payload.name === 'string' ? payload.name : '');
      setEditMethodKey(typeof payload.method_key === 'string' ? payload.method_key : '');
      setEditMethodDescription(typeof payload.description === 'string' ? payload.description : '');
      return;
    }
    if (entry.kind === 'coffee_bean') {
      setEditingEntryId(entry.id);
      setEditKind('coffee_bean');
      setEditBeanName(typeof payload.name === 'string' ? payload.name : '');
      setEditBeanRoaster(typeof payload.roaster === 'string' ? payload.roaster : '');
      setEditBeanRoastLevel(typeof payload.roast_level === 'string' ? payload.roast_level : 'light');
      setEditBeanCountry(typeof payload.country === 'string' ? payload.country : '');
      setEditBeanRegion(normalizeStringList(payload.region).join('\n'));
      setEditBeanVariety(normalizeStringList(payload.variety).join('\n'));
      setEditBeanProcess(typeof payload.process === 'string' ? payload.process : '');
      setEditBeanTastingNotes(
        Array.isArray(payload.tasting_notes)
          ? payload.tasting_notes.filter((note): note is string => typeof note === 'string').join('\n')
          : ''
      );
      setEditBeanSourceUrl(typeof payload.source_url === 'string' ? payload.source_url : '');
      return;
    }
    setEditingEntryId(entry.id);
    setEditKind('recipe');
    const rawSteps = Array.isArray(payload.steps) ? payload.steps : [];
    setEditName(typeof payload.name === 'string' ? payload.name : '');
    setEditAuthor(typeof payload.author === 'string' ? payload.author : '');
    setEditMethod(typeof payload.method === 'string' ? payload.method : 'other');
    setEditCoffeeGrams(String(payload.baseCoffeeGrams ?? 15));
    setEditWaterGrams(String(payload.baseWaterGrams ?? 250));
    setEditWaterTempC(payload.waterTempC === undefined || payload.waterTempC === null ? '' : String(payload.waterTempC));
    const rawTempRange = typeof payload.waterTempRangeC === 'object' && payload.waterTempRangeC !== null
      ? payload.waterTempRangeC as Record<string, unknown>
      : undefined;
    setEditWaterTemperatureMode(rawTempRange ? 'range' : 'single');
    setEditWaterTempRangeMinC(typeof rawTempRange?.min === 'number' ? String(rawTempRange.min) : '');
    setEditWaterTempRangeMaxC(typeof rawTempRange?.max === 'number' ? String(rawTempRange.max) : '');
    setEditSteps(
      rawSteps.map((raw, index) => {
        const record = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
        const label = typeof record.label === 'string' ? record.label : '';
        return {
          id: typeof record.id === 'string' && record.id.trim() ? record.id : `step-${index + 1}`,
          phase: isBrewPhase(record.phase) ? record.phase : phaseFromLabel(label) ?? 'Pour',
          durationSec: String(record.durationSec ?? 30),
          targetWaterGrams: String(record.targetWaterGrams ?? 250),
          tip: typeof record.tip === 'string' ? record.tip : '',
          originalStep: record,
        };
      })
    );
  };

  const updateEditStep = (id: string, patch: Partial<AdminRecipeStepForm>) => {
    setEditSteps((current) => {
      const next = current.map((step) => (step.id === id ? { ...step, ...patch } : step));
      const changedIndex = next.findIndex((step) => step.id === id);
      if (changedIndex >= 0 && patch.phase && isRestPhase(patch.phase)) {
        next[changedIndex] = {
          ...next[changedIndex],
          targetWaterGrams: next[changedIndex - 1]?.targetWaterGrams ?? '0',
        };
      }
      if (changedIndex >= 0 && (patch.phase !== undefined || patch.targetWaterGrams !== undefined)) {
        for (let index = changedIndex + 1; index < next.length && isRestPhase(next[index].phase); index++) {
          next[index] = { ...next[index], targetWaterGrams: next[index - 1].targetWaterGrams };
        }
      }
      return next;
    });
  };

  const removeEditStep = (id: string) => {
    setEditSteps((current) => {
      const next = current.filter((step) => step.id !== id);
      for (let index = 0; index < next.length; index++) {
        if (isRestPhase(next[index].phase)) {
          next[index] = {
            ...next[index],
            targetWaterGrams: next[index - 1]?.targetWaterGrams ?? '0',
          };
        }
      }
      return next;
    });
  };

  const handleSaveEditedEntry = async () => {
    if (!supabase || !editingEntryId) return;
    const name = editName.trim();
    const baseCoffeeGrams = Number(editCoffeeGrams);
    const baseWaterGrams = Number(editWaterGrams);
    const parsedTemp = editWaterTempC.trim() ? Number(editWaterTempC) : undefined;
    const hasTempRangeMin = editWaterTempRangeMinC.trim() !== '';
    const hasTempRangeMax = editWaterTempRangeMaxC.trim() !== '';
    const parsedTempRange = editWaterTemperatureMode === 'range' && hasTempRangeMin && hasTempRangeMax
      ? { min: Number(editWaterTempRangeMinC), max: Number(editWaterTempRangeMaxC) }
      : undefined;

    if (!name || !Number.isFinite(baseCoffeeGrams) || baseCoffeeGrams <= 0 || !Number.isFinite(baseWaterGrams) || baseWaterGrams <= 0 ||
      (parsedTemp === undefined || !Number.isFinite(parsedTemp) || parsedTemp < 0 || parsedTemp > 100)) {
      setErrorMessage('Enter a recipe name, positive coffee and water amounts, and a default temperature (0–100°C).');
      return;
    }
    if (
      (editWaterTemperatureMode === 'range' && (!hasTempRangeMin || !hasTempRangeMax)) ||
      (parsedTempRange !== undefined &&
        (!Number.isFinite(parsedTempRange.min) ||
          !Number.isFinite(parsedTempRange.max) ||
          parsedTempRange.min < 0 ||
          parsedTempRange.min > parsedTempRange.max ||
          parsedTempRange.max > 100))
    ) {
      setErrorMessage('Enter both recommended temperature bounds between 0 and 100°C, with the minimum no greater than the maximum.');
      return;
    }
    if (
      parsedTempRange !== undefined &&
      (parsedTemp < parsedTempRange.min || parsedTemp > parsedTempRange.max)
    ) {
      setErrorMessage('The recipe temperature must be within the recommended temperature range.');
      return;
    }
    if (editSteps.length === 0) {
      setErrorMessage('Add at least one recipe step.');
      return;
    }

    const parsedSteps: Array<Record<string, unknown>> = [];
    let previousTarget = 0;
    for (const step of editSteps) {
      const durationSec = Number(step.durationSec);
      const targetWaterGrams = Number(step.targetWaterGrams);
      const originalLabel = typeof step.originalStep?.label === 'string' ? step.originalStep.label : '';
      const originalDuration = Number(step.originalStep?.durationSec);
      const originalTarget = Number(step.originalStep?.targetWaterGrams);
      const unchangedLegacyStep = step.originalStep !== undefined &&
        step.originalStep.phase === undefined &&
        step.phase === (phaseFromLabel(originalLabel) ?? 'Pour') &&
        durationSec === originalDuration &&
        targetWaterGrams === originalTarget &&
        (step.tip.trim() || undefined) === (typeof step.originalStep.tip === 'string' ? step.originalStep.tip : undefined);
      if (
        !Number.isFinite(durationSec) ||
        durationSec <= 0 ||
        !Number.isFinite(targetWaterGrams) ||
        targetWaterGrams < previousTarget ||
        targetWaterGrams > baseWaterGrams ||
        (!unchangedLegacyStep &&
          (isRestPhase(step.phase)
            ? targetWaterGrams !== previousTarget
            : targetWaterGrams <= previousTarget))
      ) {
        setErrorMessage('Bloom and Pour phases must add water; Wait and Drawdown must keep the previous water target.');
        return;
      }
      if (unchangedLegacyStep && step.originalStep) {
        parsedSteps.push(step.originalStep);
      } else {
        parsedSteps.push({
          id: step.id,
          label: step.phase,
          phase: step.phase,
          durationSec,
          targetWaterGrams,
          tip: step.tip.trim() || undefined,
        });
      }
      previousTarget = targetWaterGrams;
    }
    if (parsedSteps[parsedSteps.length - 1].targetWaterGrams !== baseWaterGrams) {
      setErrorMessage('The final step water target must match the recipe water amount.');
      return;
    }

    const payload: Record<string, unknown> = {
      name,
      author: editAuthor.trim() || undefined,
      method: editMethod,
      baseCoffeeGrams,
      baseWaterGrams,
      waterTempC: parsedTemp,
      waterTempRangeC: parsedTempRange,
      steps: parsedSteps,
    };

    setIsSavingEntry(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await adminUpdateCommunityEntry(supabase, editingEntryId, payload);
      setStatusMessage('Community entry updated.');
      setEditingEntryId(null);
      setEditKind(null);
      await refresh();
      window.dispatchEvent(new Event('coffee-journal-community-updated'));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not update the community entry.');
    } finally {
      setIsSavingEntry(false);
    }
  };

  const handleSaveEditedMethod = async () => {
    if (!supabase || !editingEntryId) return;
    const name = editMethodName.trim();
    const methodKey = editMethodKey.trim();
    if (!name || !methodKey) {
      setErrorMessage('A brew method needs both a name and a method key.');
      return;
    }

    setIsSavingEntry(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await adminUpdateCommunityMethod(supabase, editingEntryId, {
        name,
        method_key: methodKey,
        description: editMethodDescription.trim() || undefined,
      });
      setStatusMessage('Community brew method updated.');
      setEditingEntryId(null);
      setEditKind(null);
      await refresh();
      window.dispatchEvent(new Event('coffee-journal-community-updated'));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not update the community brew method.');
    } finally {
      setIsSavingEntry(false);
    }
  };

  const handleSaveEditedBean = async () => {
    if (!supabase || !editingEntryId) return;
    const name = editBeanName.trim();
    if (!name) {
      setErrorMessage('A coffee entry needs a name.');
      return;
    }

    setIsSavingEntry(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await adminUpdateCommunityBean(supabase, editingEntryId, {
        name,
        roaster: editBeanRoaster.trim() || undefined,
        roast_level: editBeanRoastLevel,
        country: editBeanCountry.trim() || undefined,
        region: normalizeStringList(editBeanRegion.split(/\r?\n|,/)),
        variety: normalizeStringList(editBeanVariety.split(/\r?\n|,/)),
        process: editBeanProcess.trim() || undefined,
        tasting_notes: editBeanTastingNotes
          .split(/\r?\n|,/)
          .map((note) => note.trim())
          .filter(Boolean),
        source_url: editBeanSourceUrl.trim() || undefined,
      });
      setStatusMessage('Community coffee entry updated.');
      setEditingEntryId(null);
      setEditKind(null);
      await refresh();
      window.dispatchEvent(new Event('coffee-journal-community-updated'));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not update the community coffee entry.');
    } finally {
      setIsSavingEntry(false);
    }
  };

  const handleDeleteDiscussion = async (discussion: CommunityDiscussion) => {
    if (!supabase) return;
    if (!window.confirm(`Delete the discussion "${discussion.title}" and all its replies? This cannot be undone.`)) return;

    setBusyEntryId(discussion.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await adminDeleteCommunityDiscussion(supabase, discussion.id);
      setStatusMessage('Discussion deleted.');
      await refresh();
      window.dispatchEvent(new Event('coffee-journal-community-updated'));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not delete the discussion.');
    } finally {
      setBusyEntryId('');
    }
  };

  const handleDeleteReply = async (reply: CommunityDiscussionReply) => {
    if (!supabase) return;
    if (!window.confirm('Delete this reply?')) return;

    setBusyEntryId(reply.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await adminDeleteCommunityDiscussionReply(supabase, reply.id);
      setStatusMessage('Reply deleted.');
      await refresh();
      window.dispatchEvent(new Event('coffee-journal-community-updated'));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not delete the reply.');
    } finally {
      setBusyEntryId('');
    }
  };

  const handleDeleteEntry = async (entry: CommunityCatalogEntry) => {
    if (!supabase) return;
    const label = getCatalogEntryLabel(entry);
    if (!window.confirm(`Delete the community entry "${label}"? This cannot be undone.`)) return;

    setBusyEntryId(entry.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await adminDeleteCommunityEntry(supabase, entry.id);
      setStatusMessage('Community entry deleted.');
      await refresh();
      window.dispatchEvent(new Event('coffee-journal-community-updated'));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not delete the community entry.');
    } finally {
      setBusyEntryId('');
    }
  };

  const filteredSubmissions = submissions.filter((submission) => {
    if (!submissionQuery.trim()) return true;
    return matchesQuery(
      submissionQuery,
      getCatalogEntryLabel({ id: submission.id, kind: submission.kind, payload: submission.payload, created_at: submission.created_at, updated_at: submission.created_at }),
      submission.kind.replace('_', ' '),
      submission.status,
      submission.review_note ?? '',
      payloadSearchText(submission.payload)
    );
  });

  const availableEntries = entries.filter((entry) => (
    publishedContentFilter === 'all' || entry.kind === publishedContentFilter
  ));
  const filteredEntries = availableEntries.filter((entry) => {
    if (!entryQuery.trim()) return true;
    return matchesQuery(entryQuery, getCatalogEntryLabel(entry), entry.kind.replace('_', ' '), payloadSearchText(entry.payload));
  });

  const availableDiscussions = publishedContentFilter === 'all' || publishedContentFilter === 'discussions'
    ? discussions
    : [];
  const filteredDiscussions = availableDiscussions.filter((discussion) => {
    if (!discussionQuery.trim()) return true;
    const replies = repliesByDiscussion[discussion.id] ?? [];
    return matchesQuery(discussionQuery, discussion.title, discussion.body, ...replies.map((reply) => reply.body));
  });
  const publishedTotal = availableEntries.length + availableDiscussions.length;
  const publishedCount = filteredEntries.length + filteredDiscussions.length;
  const hasPublishedSearch =
    (publishedContentFilter !== 'discussions' && Boolean(entryQuery.trim())) ||
    ((publishedContentFilter === 'all' || publishedContentFilter === 'discussions') && Boolean(discussionQuery.trim()));

  if (!supabase) return <div className="card">Cloud configuration is required for admin review.</div>;

  return (
    <div>
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Admin Review</h1>
      <p className="card">Only entries approved here are visible in the shared catalog. Database policies enforce admin access.</p>

      <section className="card">
      <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Pending submissions ({filteredSubmissions.length}{submissionQuery.trim() ? ` / ${submissions.length}` : ''})</h2>
      <SearchFilter label="Search submissions" placeholder="Search submissions..." value={submissionQuery} onChange={setSubmissionQuery} resultCount={filteredSubmissions.length} totalCount={submissions.length} />
      {isLoading ? <div role="status">Loading submissions…</div> : submissions.length === 0 ? (
        <div>No submissions are waiting for review.</div>
      ) : filteredSubmissions.length === 0 ? (
        <div style={{ color: 'var(--text-muted)' }}>No matching submissions.</div>
      ) : filteredSubmissions.map((submission) => (
        <article className="card" key={submission.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
            <strong>{getCatalogEntryLabel({
              id: submission.id,
              kind: submission.kind,
              payload: submission.payload,
              created_at: submission.created_at,
              updated_at: submission.created_at,
            })}</strong>
            <span className="badge">{submission.kind.replace('_', ' ')}</span>
          </div>
          {submission.kind === 'recipe' ? (
            <div style={{ margin: '0.75rem 0', fontSize: '0.9rem' }}>
              {(() => {
                const payload = submission.payload as Record<string, unknown>;
                const steps = Array.isArray(payload.steps) ? payload.steps : [];
                return (
                  <>
                    <div><strong>Name:</strong> {String(payload.name ?? '—')}</div>
                    {payload.author ? <div><strong>Author:</strong> {String(payload.author)}</div> : null}
                    <div><strong>Method:</strong> {String(payload.method ?? '—')}</div>
                    <div><strong>Coffee / Water:</strong> {String(payload.baseCoffeeGrams ?? '—')} g / {String(payload.baseWaterGrams ?? '—')} g</div>
                    {payload.waterTempC !== undefined && payload.waterTempC !== null ? (
                      <div>
                        <strong>Temperature:</strong> {String(payload.waterTempC)} °C
                        {typeof payload.waterTempRangeC === 'object' &&
                        payload.waterTempRangeC !== null &&
                        !Array.isArray(payload.waterTempRangeC) &&
                        'min' in payload.waterTempRangeC &&
                        'max' in payload.waterTempRangeC
                          ? ` (recommended ${String(payload.waterTempRangeC.min)}–${String(payload.waterTempRangeC.max)} °C)`
                          : ''}
                      </div>
                    ) : null}
                    <div style={{ marginTop: '0.5rem', fontWeight: 600 }}>Steps</div>
                    <ol style={{ margin: '0.25rem 0 0 1.25rem', padding: 0 }}>
                      {steps.map((step, index) => {
                        const record = (typeof step === 'object' && step !== null ? step : {}) as Record<string, unknown>;
                        return (
                          <li key={String(record.id ?? index)} style={{ marginBottom: '0.35rem' }}>
                            <strong>{String(record.phase ?? record.label ?? `Step ${index + 1}`)}</strong>
                            {' — '}
                            {String(record.durationSec ?? '—')} s, {String(record.targetWaterGrams ?? '—')} g water
                            {record.pourDurationSec !== undefined && record.pourDurationSec !== null
                              ? `, pour ${String(record.pourDurationSec)} s`
                              : ''}
                            {typeof record.tip === 'string' && record.tip.trim()
                              ? ` — ${record.tip}`
                              : ''}
                          </li>
                        );
                      })}
                    </ol>
                  </>
                );
              })()}
            </div>
          ) : (
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.85rem' }}>
              {JSON.stringify(submission.payload, null, 2)}
            </pre>
          )}
          <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.65rem' }}>
            Review note (required for rejection)
            <textarea className="input-field" rows={2} maxLength={500} value={notes[submission.id] ?? ''}
              onChange={(event) => setNotes((current) => ({ ...current, [submission.id]: event.target.value }))} />
          </label>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" disabled={busySubmissionId === submission.id}
              onClick={() => void handleReview(submission, 'approved')}>
              <Check size={16} />
              <span>Approve</span>
            </button>
            <button type="button" className="btn-secondary" disabled={busySubmissionId === submission.id}
              onClick={() => void handleReview(submission, 'rejected')}>
              <X size={16} />
              <span>Reject</span>
            </button>
          </div>
        </article>
      ))}
      </section>

      <CollapsibleSection title={`Published community entries (${publishedCount}${hasPublishedSearch ? ` / ${publishedTotal}` : ''})`}>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.65rem' }}>
          Content type
          <select
            className="input-field"
            aria-label="Published content type"
            value={publishedContentFilter}
            onChange={(event) => setPublishedContentFilter(event.target.value as PublishedContentFilter)}
          >
            <option value="all">All</option>
            <option value="brew_method">Brew methods</option>
            <option value="coffee_bean">Coffee beans</option>
            <option value="grinder">Grinders</option>
            <option value="recipe">Recipes</option>
            <option value="discussions">Discussions</option>
          </select>
        </label>
        {publishedContentFilter !== 'discussions' && (
          <SearchFilter label="Search entries" placeholder="Search entries..." value={entryQuery} onChange={setEntryQuery} resultCount={filteredEntries.length} totalCount={availableEntries.length} />
        )}
        {publishedContentFilter === 'discussions' ? null : availableEntries.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>
            {entries.length === 0 ? 'No community entries have been published yet.' : 'No entries in this category.'}
          </p>
        ) : filteredEntries.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No matching entries.</p>
        ) : filteredEntries.map((entry) => (
          <article className="recipe-list-item" key={entry.id}>
            <div>
              <strong>{getCatalogEntryLabel(entry)}</strong>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                {entry.kind.replace('_', ' ')}
                {entry.kind === 'brew_method' && typeof entry.payload.method_key === 'string' ? ` · ${entry.payload.method_key}` : ''}
                {entry.kind === 'coffee_bean' && typeof entry.payload.roaster === 'string' ? ` · ${entry.payload.roaster}` : ''}
              </div>
            </div>
            {editingEntryId === entry.id && editKind === entry.kind ? (
              entry.kind === 'recipe' ? (
                <div style={{ marginTop: '0.75rem' }}>
                  <div className="recipe-form-grid">
                    <label>
                      Name *
                      <input className="input-field" value={editName} onChange={(event) => setEditName(event.target.value)} />
                    </label>
                    <label>
                      Author
                      <input className="input-field" value={editAuthor} onChange={(event) => setEditAuthor(event.target.value)} />
                    </label>
                    <label>
                      Method
                      <select className="input-field" value={editMethod} onChange={(event) => setEditMethod(event.target.value as BrewMethodId)}>
                        {DEFAULT_BREW_METHODS.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}
                      </select>
                    </label>
                    <label>
                      Coffee [g] *
                      <input className="input-field" type="number" min="0.1" step="0.1" value={editCoffeeGrams} onChange={(event) => setEditCoffeeGrams(event.target.value)} />
                    </label>
                    <label>
                      Water [g] *
                      <input className="input-field" type="number" min="0.1" step="0.1" value={editWaterGrams} onChange={(event) => setEditWaterGrams(event.target.value)} />
                    </label>
                    <label>
                      Water Temperature Type *
                      <select
                        className="input-field"
                        value={editWaterTemperatureMode}
                        onChange={(event) => setEditWaterTemperatureMode(event.target.value === 'range' ? 'range' : 'single')}
                      >
                        <option value="single">One temperature</option>
                        <option value="range">Temperature range</option>
                      </select>
                    </label>
                    <label>
                      Default Water Temperature [°C] *
                      <input className="input-field" type="number" min="0" max="100" step="0.5" required value={editWaterTempC} onChange={(event) => setEditWaterTempC(event.target.value)} />
                    </label>
                    {editWaterTemperatureMode === 'range' && (
                      <>
                        <label>
                          Recommended Min Temperature [°C] *
                          <input className="input-field" type="number" min="0" max="100" step="0.5" required value={editWaterTempRangeMinC} onChange={(event) => setEditWaterTempRangeMinC(event.target.value)} />
                        </label>
                        <label>
                          Recommended Max Temperature [°C] *
                          <input className="input-field" type="number" min="0" max="100" step="0.5" required value={editWaterTempRangeMaxC} onChange={(event) => setEditWaterTempRangeMaxC(event.target.value)} />
                        </label>
                      </>
                    )}
                  </div>

                  <div style={{ fontWeight: 700, margin: '0.75rem 0 0.4rem' }}>Steps</div>
                  {editSteps.map((step, index) => (
                    <fieldset className="recipe-step" key={step.id}>
                      <legend>Step {index + 1}</legend>
                      <div className="recipe-form-grid">
                        <label>
                          Phase *
                          <select
                            className="input-field"
                            required
                            value={step.phase}
                            onChange={(event) => {
                              if (isBrewPhase(event.target.value)) updateEditStep(step.id, { phase: event.target.value });
                            }}
                          >
                            {BREW_PHASES.map((phase) => <option key={phase} value={phase}>{phase}</option>)}
                          </select>
                        </label>
                        <label>
                          Duration [s] *
                          <input className="input-field" type="number" min="0.1" step="0.1" required value={step.durationSec} onChange={(event) => updateEditStep(step.id, { durationSec: event.target.value })} />
                        </label>
                        <label>
                          Target Water [g] *
                          <input
                            className="input-field"
                            type="number"
                            min="0"
                            step="0.1"
                            required
                            disabled={isRestPhase(step.phase)}
                            value={step.targetWaterGrams}
                            onChange={(event) => updateEditStep(step.id, { targetWaterGrams: event.target.value })}
                          />
                        </label>
                        <label>
                          Tip
                          <input className="input-field" value={step.tip} onChange={(event) => updateEditStep(step.id, { tip: event.target.value })} />
                        </label>
                      </div>
                      <button type="button" className="btn-secondary" disabled={editSteps.length === 1} onClick={() => removeEditStep(step.id)}>
                        Remove step
                      </button>
                    </fieldset>
                  ))}
                  <button type="button" className="btn-secondary" onClick={() => setEditSteps((current) => [...current, createAdminStep(current[current.length - 1]?.targetWaterGrams ?? editWaterGrams, 'Pour')])}>
                    <Plus size={18} />
                    <span>Add Step</span>
                  </button>

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                    <button type="button" className="btn-primary" disabled={isSavingEntry} onClick={() => void handleSaveEditedEntry()}>
                      <Check size={16} />
                      <span>Save Changes</span>
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => { setEditingEntryId(null); setEditKind(null); }}>
                      <X size={16} />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              ) : entry.kind === 'brew_method' ? (
                <div style={{ marginTop: '0.75rem' }}>
                  <div className="recipe-form-grid">
                    <label>
                      Name *
                      <input className="input-field" value={editMethodName} onChange={(event) => setEditMethodName(event.target.value)} />
                    </label>
                    <label>
                      Method key *
                      <input className="input-field" value={editMethodKey} onChange={(event) => setEditMethodKey(event.target.value)} />
                    </label>
                    <label>
                      Description
                      <input className="input-field" value={editMethodDescription} onChange={(event) => setEditMethodDescription(event.target.value)} />
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                    <button type="button" className="btn-primary" disabled={isSavingEntry} onClick={() => void handleSaveEditedMethod()}>
                      <Check size={16} />
                      <span>Save Changes</span>
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => { setEditingEntryId(null); setEditKind(null); }}>
                      <X size={16} />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ marginTop: '0.75rem' }}>
                  <div className="recipe-form-grid">
                    <label>
                      Name *
                      <input className="input-field" value={editBeanName} onChange={(event) => setEditBeanName(event.target.value)} />
                    </label>
                    <label>
                      Roaster
                      <input className="input-field" value={editBeanRoaster} onChange={(event) => setEditBeanRoaster(event.target.value)} />
                    </label>
                    <label>
                      Roast level
                      <select className="input-field" value={editBeanRoastLevel} onChange={(event) => setEditBeanRoastLevel(event.target.value)}>
                        {ROAST_LEVEL_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Country
                      <input className="input-field" value={editBeanCountry} onChange={(event) => setEditBeanCountry(event.target.value)} />
                    </label>
                    <label>
                      Region
                      <textarea className="input-field" rows={2} value={editBeanRegion} onChange={(event) => setEditBeanRegion(event.target.value)} />
                    </label>
                    <label>
                      Variety
                      <textarea className="input-field" rows={2} value={editBeanVariety} onChange={(event) => setEditBeanVariety(event.target.value)} />
                    </label>
                    <label>
                      Process
                      <input className="input-field" value={editBeanProcess} onChange={(event) => setEditBeanProcess(event.target.value)} />
                    </label>
                    <label style={{ gridColumn: '1 / -1' }}>
                      Tasting notes (one per line)
                      <textarea
                        className="input-field"
                        rows={3}
                        value={editBeanTastingNotes}
                        onChange={(event) => setEditBeanTastingNotes(event.target.value)}
                      />
                    </label>
                    <label>
                      Source URL
                      <input className="input-field" value={editBeanSourceUrl} onChange={(event) => setEditBeanSourceUrl(event.target.value)} />
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                    <button type="button" className="btn-primary" disabled={isSavingEntry} onClick={() => void handleSaveEditedBean()}>
                      <Check size={16} />
                      <span>Save Changes</span>
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => { setEditingEntryId(null); setEditKind(null); }}>
                      <X size={16} />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <button type="button" className="btn-secondary" disabled={busyEntryId === entry.id} onClick={() => startEdit(entry)}>
                  <Pencil size={16} />
                  <span>Edit</span>
                </button>
                <button type="button" className="btn-secondary" disabled={busyEntryId === entry.id} onClick={() => void handleDeleteEntry(entry)}>
                  <Trash2 size={16} />
                  <span>Delete</span>
                </button>
              </div>
            )}
          </article>
        ))}

        {(publishedContentFilter === 'all' || publishedContentFilter === 'discussions') && (
          <>
            <SearchFilter label="Search discussions" placeholder="Search discussions..." value={discussionQuery} onChange={setDiscussionQuery} resultCount={filteredDiscussions.length} totalCount={availableDiscussions.length} />
            {availableDiscussions.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No discussions yet.</p>
            ) : filteredDiscussions.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No matching discussions.</p>
            ) : filteredDiscussions.map((discussion) => {
              const replies = repliesByDiscussion[discussion.id] ?? [];
              return (
                <article className="recipe-list-item" key={discussion.id}>
                  <div style={{ flex: 1 }}>
                    <strong>{discussion.title}</strong>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem', whiteSpace: 'pre-wrap' }}>{discussion.body}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>{replies.length} repl{replies.length === 1 ? 'y' : 'ies'}</div>
                    {replies.length > 0 && (
                      <ul style={{ listStyle: 'none', padding: 0, margin: '0.4rem 0 0' }}>
                        {replies.map((reply) => (
                          <li key={reply.id} className="recipe-step" style={{ marginBottom: '0.3rem', padding: '0.4rem', display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
                            <span style={{ whiteSpace: 'pre-wrap' }}>{reply.body}</span>
                            <button type="button" className="btn-secondary" disabled={busyEntryId === reply.id}
                              onClick={() => void handleDeleteReply(reply)} aria-label="Delete reply">
                              <Trash2 size={14} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <button type="button" className="btn-secondary" disabled={busyEntryId === discussion.id}
                    onClick={() => void handleDeleteDiscussion(discussion)} aria-label={`Delete discussion ${discussion.title}`}>
                    <Trash2 size={16} />
                    <span>Delete</span>
                  </button>
                </article>
              );
            })}
          </>
        )}
      </CollapsibleSection>

      {errorMessage && <p role="alert" style={{ color: 'var(--primary)' }}>{errorMessage}</p>}
      {statusMessage && <p role="status" style={{ color: 'var(--accent)' }}>{statusMessage}</p>}
    </div>
  );
}
