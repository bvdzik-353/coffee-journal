import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { Trash2 } from 'lucide-react';
import { CollapsibleSection } from '../../ui/CollapsibleSection';
import type { CommunityDiscussion, CommunityDiscussionReply } from '../../domain/communityCatalog';
import {
  addDiscussionReply,
  createDiscussion,
  deleteDiscussion,
  deleteDiscussionReply,
  getDiscussion,
  getDiscussions,
} from '../../storage/communityCatalogRepository';
import { supabase } from '../../storage/supabaseClient';
import { SearchFilter } from '../../ui/SearchFilter';
import { matchesQuery } from '../../domain/textSearch';

interface CommunityDiscussionsProps {
  user: User | null;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

export function CommunityDiscussions({ user }: CommunityDiscussionsProps) {
  const [discussions, setDiscussions] = useState<CommunityDiscussion[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replies, setReplies] = useState<CommunityDiscussionReply[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [query, setQuery] = useState('');

  const refreshDiscussions = useCallback(async () => {
    const client = supabase;
    if (!client) return;
    try {
      const list = await getDiscussions(client);
      setDiscussions(list);
      setErrorMessage('');
      setSelectedId((current) => (current && list.some((item) => item.id === current) ? current : null));
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load discussions.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshDiscussions);
  }, [refreshDiscussions]);

  useEffect(() => {
    const client = supabase;
    if (!client || !selectedId) return;
    let cancelled = false;
    void getDiscussion(client, selectedId)
      .then(({ replies: loaded }) => {
        if (!cancelled) setReplies(loaded);
      })
      .catch((error: unknown) => {
        if (!cancelled) setErrorMessage(error instanceof Error ? error.message : 'Could not load replies.');
      });
    return () => { cancelled = true; };
  }, [selectedId]);

  const selectDiscussion = (id: string | null) => {
    setSelectedId(id);
    setReplies([]);
  };

  const filteredDiscussions = discussions.filter((discussion) =>
    matchesQuery(query, discussion.title, discussion.body)
  );

  const notifyUpdated = () => window.dispatchEvent(new Event('coffee-journal-community-updated'));

  const refreshSelectedReplies = async () => {
    const client = supabase;
    if (!client || !selectedId) return;
    const { replies: loaded } = await getDiscussion(client, selectedId);
    setReplies(loaded);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const client = supabase;
    if (!client || !user) return;
    setIsSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const created = await createDiscussion(client, title.trim(), body.trim());
      setTitle('');
      setBody('');
      setStatusMessage('Discussion published.');
      await refreshDiscussions();
      setSelectedId(created.id);
      notifyUpdated();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not create the discussion.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const client = supabase;
    if (!client || !user || !selectedId) return;
    setIsSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await addDiscussionReply(client, selectedId, replyBody.trim());
      setReplyBody('');
      await refreshSelectedReplies();
      await refreshDiscussions();
      notifyUpdated();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not add the reply.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteDiscussion = async (discussion: CommunityDiscussion) => {
    const client = supabase;
    if (!client) return;
    if (!window.confirm(`Delete the discussion "${discussion.title}"? This cannot be undone.`)) return;
    setIsSaving(true);
    setErrorMessage('');
    try {
      await deleteDiscussion(client, discussion.id);
      setSelectedId(null);
      await refreshDiscussions();
      notifyUpdated();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not delete the discussion.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteReply = async (reply: CommunityDiscussionReply) => {
    const client = supabase;
    if (!client) return;
    if (!window.confirm('Delete this reply?')) return;
    setIsSaving(true);
    setErrorMessage('');
    try {
      await deleteDiscussionReply(client, reply.id);
      await refreshSelectedReplies();
      await refreshDiscussions();
      notifyUpdated();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not delete the reply.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!supabase) {
    return <div className="card">Community discussions require cloud configuration.</div>;
  }

  return (
    <div>
      {user ? (
        <CollapsibleSection title="Start a discussion">
        <form onSubmit={(event) => void handleCreate(event)}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.5rem' }}>
            Title
            <input className="input-field" required maxLength={200} value={title}
              onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.5rem' }}>
            Message
            <textarea className="input-field" required rows={3} maxLength={10000} value={body}
              onChange={(event) => setBody(event.target.value)} />
          </label>
          <button type="submit" className="btn-primary" disabled={isSaving || !title.trim() || !body.trim()}>
            {isSaving ? 'Posting…' : 'Post discussion'}
          </button>
          <p style={{ marginBottom: 0, color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            Discussions are visible to everyone. Admins can remove inappropriate content.
          </p>
        </form>
        </CollapsibleSection>
      ) : (
        <CollapsibleSection title="Community discussions">
          <p>Browse discussions below. Sign in from Home to start a discussion or reply.</p>
        </CollapsibleSection>
      )}

      <CollapsibleSection title={`Discussions (${filteredDiscussions.length}${query.trim() ? ` / ${discussions.length}` : ''})`}>
        <SearchFilter
          label="Search discussions"
          placeholder="Search topics..."
          value={query}
          onChange={setQuery}
          resultCount={filteredDiscussions.length}
          totalCount={discussions.length}
        />
        {isLoading ? <p role="status">Loading discussions…</p> : discussions.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No discussions yet.</p>
        ) : filteredDiscussions.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No matching discussions.</p>
        ) : filteredDiscussions.map((discussion) => (
          <article className="recipe-list-item" key={discussion.id}>
            <div>
              <strong>{discussion.title}</strong>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                {formatDate(discussion.created_at)}
              </div>
              {selectedId === discussion.id ? (
                <div style={{ marginTop: '0.5rem' }}>
                  <p style={{ whiteSpace: 'pre-wrap', margin: '0.35rem 0' }}>{discussion.body}</p>
                  {replies.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)' }}>No replies yet.</p>
                  ) : (
                    <ul style={{ listStyle: 'none', padding: 0, margin: '0.5rem 0' }}>
                      {replies.map((reply) => (
                        <li key={reply.id} className="recipe-step" style={{ marginBottom: '0.4rem', padding: '0.5rem' }}>
                          <div style={{ whiteSpace: 'pre-wrap' }}>{reply.body}</div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
                            <span>{formatDate(reply.created_at)}</span>
                            {user && user.id === reply.created_by && (
                              <button type="button" className="btn-secondary" disabled={isSaving}
                                onClick={() => void handleDeleteReply(reply)} aria-label="Delete reply">
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {user ? (
                    <form onSubmit={(event) => void handleReply(event)} style={{ marginTop: '0.5rem' }}>
                      <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.4rem' }}>
                        Reply
                        <textarea className="input-field" required rows={2} maxLength={5000} value={replyBody}
                          onChange={(event) => setReplyBody(event.target.value)} />
                      </label>
                      <button type="submit" className="btn-secondary" disabled={isSaving || !replyBody.trim()}>
                        {isSaving ? 'Posting…' : 'Reply'}
                      </button>
                    </form>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <button type="button" className="btn-secondary" aria-expanded={selectedId === discussion.id}
                onClick={() => selectDiscussion(selectedId === discussion.id ? null : discussion.id)}>
                {selectedId === discussion.id ? 'Hide' : 'Open'}
              </button>
              {user && user.id === discussion.created_by && (
                <button type="button" className="btn-secondary" disabled={isSaving}
                  onClick={() => void handleDeleteDiscussion(discussion)} aria-label={`Delete discussion ${discussion.title}`}>
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          </article>
        ))}
      </CollapsibleSection>

      {errorMessage && <p role="alert" style={{ color: 'var(--primary)' }}>{errorMessage}</p>}
      {statusMessage && <p role="status" style={{ color: 'var(--accent)' }}>{statusMessage}</p>}
    </div>
  );
}
