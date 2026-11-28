import { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import type { CommunityCatalogSubmission } from '../../domain/communityCatalog';
import { getCatalogEntryLabel } from '../../domain/communityCatalog';
import {
  getPendingCatalogSubmissions,
  reviewCommunityCatalogSubmission,
} from '../../storage/communityCatalogRepository';
import { supabase } from '../../storage/supabaseClient';

export function AdminReviewView() {
  const [submissions, setSubmissions] = useState<CommunityCatalogSubmission[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [busySubmissionId, setBusySubmissionId] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const refresh = useCallback(async () => {
    if (!supabase) return;
    try {
      setSubmissions(await getPendingCatalogSubmissions(supabase));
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

  if (!supabase) return <div className="card">Cloud configuration is required for catalog review.</div>;

  return (
    <div>
      <h1 style={{ marginTop: 0, fontSize: '1.45rem' }}>Catalog Review</h1>
      <p className="card">Only entries approved here are visible in the shared catalog. Database policies enforce admin access.</p>
      {isLoading ? <div className="card" role="status">Loading submissions…</div> : submissions.length === 0 ? (
        <div className="card">No submissions are waiting for review.</div>
      ) : submissions.map((submission) => (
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
                      <div><strong>Temperature:</strong> {String(payload.waterTempC)} °C</div>
                    ) : null}
                    <div style={{ marginTop: '0.5rem', fontWeight: 600 }}>Steps</div>
                    <ol style={{ margin: '0.25rem 0 0 1.25rem', padding: 0 }}>
                      {steps.map((step, index) => {
                        const record = (typeof step === 'object' && step !== null ? step : {}) as Record<string, unknown>;
                        return (
                          <li key={String(record.id ?? index)} style={{ marginBottom: '0.35rem' }}>
                            <strong>{String(record.label ?? `Step ${index + 1}`)}</strong>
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
      {errorMessage && <p role="alert" style={{ color: 'var(--primary)' }}>{errorMessage}</p>}
      {statusMessage && <p role="status" style={{ color: 'var(--accent)' }}>{statusMessage}</p>}
    </div>
  );
}
