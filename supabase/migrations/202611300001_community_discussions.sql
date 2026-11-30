-- Community Discussions: standalone topics + replies.
-- Separate from the community catalog; visible once posted (no admin approval); admin can delete.
-- NOTE: PostgreSQL forbids subqueries in DEFAULT -> use `default auth.uid()`, NOT `default (select auth.uid())`.

create table if not exists public.community_discussions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 200),
  body text not null check (length(trim(body)) between 1 and 10000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.community_discussion_replies (
  id uuid primary key default gen_random_uuid(),
  discussion_id uuid not null references public.community_discussions (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 5000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists community_discussion_replies_discussion_idx
  on public.community_discussion_replies (discussion_id, created_at);
create index if not exists community_discussions_created_at_idx
  on public.community_discussions (created_at desc);

alter table public.community_discussions enable row level security;
alter table public.community_discussion_replies enable row level security;

grant select on public.community_discussions to anon, authenticated;
grant select on public.community_discussion_replies to anon, authenticated;
grant insert, update, delete on public.community_discussions to authenticated;
grant insert, delete on public.community_discussion_replies to authenticated;

drop policy if exists "Anyone can read discussions" on public.community_discussions;
create policy "Anyone can read discussions"
  on public.community_discussions for select to anon, authenticated using (true);

drop policy if exists "Signed-in users can start discussions" on public.community_discussions;
create policy "Signed-in users can start discussions"
  on public.community_discussions for insert to authenticated
  with check (created_by = (select auth.uid()));

drop policy if exists "Authors can update own discussions" on public.community_discussions;
create policy "Authors can update own discussions"
  on public.community_discussions for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));

drop policy if exists "Authors can delete own discussions" on public.community_discussions;
create policy "Authors can delete own discussions"
  on public.community_discussions for delete to authenticated
  using (created_by = (select auth.uid()));

drop policy if exists "Anyone can read discussion replies" on public.community_discussion_replies;
create policy "Anyone can read discussion replies"
  on public.community_discussion_replies for select to anon, authenticated using (true);

drop policy if exists "Signed-in users can reply" on public.community_discussion_replies;
create policy "Signed-in users can reply"
  on public.community_discussion_replies for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (select 1 from public.community_discussions d where d.id = discussion_id)
  );

drop policy if exists "Authors can delete own replies" on public.community_discussion_replies;
create policy "Authors can delete own replies"
  on public.community_discussion_replies for delete to authenticated
  using (created_by = (select auth.uid()));

create or replace function public.admin_delete_community_discussion(p_discussion_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_admin_id uuid := (select auth.uid());
begin
  if v_admin_id is null or not (select public.is_app_admin()) then
    raise exception 'Administrator access is required.';
  end if;
  if p_discussion_id is null or not exists (
    select 1 from public.community_discussions where id = p_discussion_id
  ) then
    raise exception 'The discussion to delete does not exist.';
  end if;
  delete from public.community_discussions where id = p_discussion_id;
end;
$$;

revoke all on function public.admin_delete_community_discussion(uuid) from public, anon;
grant execute on function public.admin_delete_community_discussion(uuid) to authenticated;

create or replace function public.admin_delete_community_discussion_reply(p_reply_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_admin_id uuid := (select auth.uid());
begin
  if v_admin_id is null or not (select public.is_app_admin()) then
    raise exception 'Administrator access is required.';
  end if;
  if p_reply_id is null or not exists (
    select 1 from public.community_discussion_replies where id = p_reply_id
  ) then
    raise exception 'The reply to delete does not exist.';
  end if;
  delete from public.community_discussion_replies where id = p_reply_id;
end;
$$;

revoke all on function public.admin_delete_community_discussion_reply(uuid) from public, anon;
grant execute on function public.admin_delete_community_discussion_reply(uuid) to authenticated;