import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CommunityCatalogEntry,
  CommunityCatalogKind,
  CommunityCatalogSubmission,
  CommunityCoffeeRating,
  CommunityDiscussion,
  CommunityDiscussionReply,
  SharedCoffeeBean,
  SharedBrewMethod,
  SharedGrinder,
} from '../domain/communityCatalog';

export async function getCommunityCatalog(client: SupabaseClient): Promise<CommunityCatalogEntry[]> {
  const { data, error } = await client
    .from('community_catalog_entries')
    .select('id,kind,payload,created_at,updated_at')
    .order('kind')
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as CommunityCatalogEntry[];
}

export async function getMyCatalogSubmissions(
  client: SupabaseClient
): Promise<CommunityCatalogSubmission[]> {
  const { data, error } = await client
    .from('community_catalog_submissions')
    .select('id,submitted_by,kind,target_entry_id,payload,status,review_note,created_at,reviewed_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as CommunityCatalogSubmission[];
}

export async function getPendingCatalogSubmissions(
  client: SupabaseClient
): Promise<CommunityCatalogSubmission[]> {
  const { data, error } = await client
    .from('community_catalog_submissions')
    .select('id,submitted_by,kind,target_entry_id,payload,status,review_note,created_at,reviewed_at')
    .eq('status', 'pending')
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as CommunityCatalogSubmission[];
}

export async function submitCommunityCatalogItem(
  client: SupabaseClient,
  kind: CommunityCatalogKind,
  payload: Record<string, unknown>,
  targetEntryId?: string
): Promise<void> {
  const { error } = await client.rpc('submit_catalog_item', {
    p_kind: kind,
    p_payload: payload,
    p_target_entry_id: targetEntryId ?? null,
  });
  if (error) throw error;
}

export async function reviewCommunityCatalogSubmission(
  client: SupabaseClient,
  submissionId: string,
  decision: 'approved' | 'rejected',
  reviewNote: string
): Promise<void> {
  const { error } = await client.rpc('review_catalog_submission', {
    p_submission_id: submissionId,
    p_decision: decision,
    p_review_note: reviewNote,
  });
  if (error) throw error;
}

export async function adminUpdateCommunityEntry(
  client: SupabaseClient,
  entryId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const { error } = await client.rpc('admin_update_community_entry', {
    p_entry_id: entryId,
    p_payload: payload,
  });
  if (error) throw error;
}

export async function adminDeleteCommunityEntry(
  client: SupabaseClient,
  entryId: string
): Promise<void> {
  const { error } = await client.rpc('admin_delete_community_entry', {
    p_entry_id: entryId,
  });
  if (error) throw error;
}

export async function adminUpdateCommunityMethod(
  client: SupabaseClient,
  entryId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const { error } = await client.rpc('admin_update_community_method', {
    p_entry_id: entryId,
    p_payload: payload,
  });
  if (error) throw error;
}

export async function adminUpdateCommunityBean(
  client: SupabaseClient,
  entryId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const { error } = await client.rpc('admin_update_community_bean', {
    p_entry_id: entryId,
    p_payload: payload,
  });
  if (error) throw error;
}

export async function submitCommunityCoffeeRating(
  client: SupabaseClient,
  coffeeEntryId: string,
  rating: number,
  note?: string
): Promise<void> {
  const { error } = await client.rpc('submit_community_coffee_rating', {
    p_coffee_entry_id: coffeeEntryId,
    p_rating: rating,
    p_note: note ?? null,
  });
  if (error) throw error;
}

export async function getCommunityCoffeeRatings(
  client: SupabaseClient,
  coffeeEntryId: string
): Promise<CommunityCoffeeRating[]> {
  const { data, error } = await client.rpc('get_community_coffee_ratings', {
    p_coffee_entry_id: coffeeEntryId,
  });
  if (error) throw error;
  const rows = (data ?? []) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    id: String(row.id),
    user_id: String(row.user_id),
    rating: Number(row.rating),
    note: typeof row.note === 'string' ? row.note : null,
    created_at: String(row.created_at),
  }));
}

export async function getCommunityCoffeeAverage(
  client: SupabaseClient,
  coffeeEntryId: string
): Promise<number | null> {
  const { data, error } = await client.rpc('get_community_coffee_average', {
    p_coffee_entry_id: coffeeEntryId,
  });
  if (error) throw error;
  const average = typeof data === 'number' ? data : Number(data ?? 0);
  return average > 0 ? average : null;
}

export async function getDiscussions(client: SupabaseClient): Promise<CommunityDiscussion[]> {
  const { data, error } = await client
    .from('community_discussions')
    .select('id,title,body,created_by,created_at,updated_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as CommunityDiscussion[];
}

export async function getDiscussion(
  client: SupabaseClient,
  discussionId: string
): Promise<{ discussion: CommunityDiscussion | null; replies: CommunityDiscussionReply[] }> {
  const { data: discussionData, error: discussionError } = await client
    .from('community_discussions')
    .select('id,title,body,created_by,created_at,updated_at')
    .eq('id', discussionId)
    .maybeSingle();
  if (discussionError) throw discussionError;
  const { data: replyData, error: replyError } = await client
    .from('community_discussion_replies')
    .select('id,discussion_id,body,created_by,created_at')
    .eq('discussion_id', discussionId)
    .order('created_at');
  if (replyError) throw replyError;
  return {
    discussion: (discussionData ?? null) as CommunityDiscussion | null,
    replies: (replyData ?? []) as CommunityDiscussionReply[],
  };
}

export async function createDiscussion(
  client: SupabaseClient,
  title: string,
  body: string
): Promise<CommunityDiscussion> {
  const { data, error } = await client
    .from('community_discussions')
    .insert({ title, body })
    .select('id,title,body,created_by,created_at,updated_at')
    .single();
  if (error) throw error;
  return data as CommunityDiscussion;
}

export async function updateDiscussion(
  client: SupabaseClient,
  discussionId: string,
  patch: { title?: string; body?: string }
): Promise<void> {
  const { error } = await client
    .from('community_discussions')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', discussionId);
  if (error) throw error;
}

export async function deleteDiscussion(client: SupabaseClient, discussionId: string): Promise<void> {
  const { error } = await client.from('community_discussions').delete().eq('id', discussionId);
  if (error) throw error;
}

export async function addDiscussionReply(
  client: SupabaseClient,
  discussionId: string,
  body: string
): Promise<void> {
  const { error } = await client.from('community_discussion_replies').insert({ discussion_id: discussionId, body });
  if (error) throw error;
}

export async function deleteDiscussionReply(client: SupabaseClient, replyId: string): Promise<void> {
  const { error } = await client.from('community_discussion_replies').delete().eq('id', replyId);
  if (error) throw error;
}

export async function adminDeleteCommunityDiscussion(client: SupabaseClient, discussionId: string): Promise<void> {
  const { error } = await client.rpc('admin_delete_community_discussion', { p_discussion_id: discussionId });
  if (error) throw error;
}

export async function adminDeleteCommunityDiscussionReply(client: SupabaseClient, replyId: string): Promise<void> {
  const { error } = await client.rpc('admin_delete_community_discussion_reply', { p_reply_id: replyId });
  if (error) throw error;
}

export function toSharedBrewMethods(entries: CommunityCatalogEntry[]): SharedBrewMethod[] {
  const methodByKey = new Map<string, SharedBrewMethod>();
  for (const entry of entries) {
    if (entry.kind !== 'brew_method') continue;
    const key = entry.payload.method_key;
    const name = entry.payload.name;
    if (typeof key === 'string' && typeof name === 'string') {
      methodByKey.set(key, { id: key, name });
    }
  }
  return Array.from(methodByKey.values()).sort((left, right) => left.name.localeCompare(right.name));
}

export function toSharedGrinders(entries: CommunityCatalogEntry[]): SharedGrinder[] {
  return entries.flatMap((entry) => {
    if (entry.kind !== 'grinder') return [];
    const brand = entry.payload.brand;
    const model = entry.payload.model;
    const type = entry.payload.type;
    if (typeof brand !== 'string' || typeof model !== 'string' || (type !== 'hand' && type !== 'electric')) {
      return [];
    }

    return [{ id: entry.id, brand, model, type }];
  });
}

export function toSharedCoffeeBeans(entries: CommunityCatalogEntry[]): SharedCoffeeBean[] {
  return entries.flatMap((entry) => {
    if (entry.kind !== 'coffee_bean') return [];
    const name = entry.payload.name;
    const roaster = entry.payload.roaster;
    if (typeof name !== 'string') return [];
    return [{ id: entry.id, name, roaster: typeof roaster === 'string' ? roaster : undefined }];
  });
}
