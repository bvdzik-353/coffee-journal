create extension if not exists pgcrypto;

create table if not exists public.user_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  record_type text not null check (record_type in ('brews', 'coffees', 'grinders', 'recipes')),
  record_id text not null,
  record jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, record_type, record_id),
  check (deleted or (record is not null and record ->> 'id' = record_id))
);

alter table public.user_records enable row level security;
grant select, insert, update, delete on public.user_records to authenticated;

create policy "Users manage their own records"
  on public.user_records
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.touch_user_record()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger user_records_touch_updated_at
  before update on public.user_records
  for each row execute function public.touch_user_record();

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.app_admins
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;

create table if not exists public.community_catalog_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('grinder', 'brew_method', 'coffee_bean')),
  payload jsonb not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.community_catalog_entries enable row level security;
grant select on public.community_catalog_entries to anon, authenticated;

create policy "Anyone can read approved catalog entries"
  on public.community_catalog_entries
  for select
  to anon, authenticated
  using (true);

create unique index if not exists community_methods_key_unique
  on public.community_catalog_entries ((lower(payload ->> 'method_key')))
  where kind = 'brew_method';

create unique index if not exists community_grinders_brand_model_unique
  on public.community_catalog_entries ((lower(payload ->> 'brand')), (lower(payload ->> 'model')))
  where kind = 'grinder';

create unique index if not exists community_beans_name_roaster_unique
  on public.community_catalog_entries ((lower(payload ->> 'name')), (lower(coalesce(payload ->> 'roaster', ''))))
  where kind = 'coffee_bean';

create table if not exists public.community_catalog_submissions (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('grinder', 'brew_method', 'coffee_bean')),
  target_entry_id uuid references public.community_catalog_entries (id) on delete set null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_submissions_pending_idx
  on public.community_catalog_submissions (created_at)
  where status = 'pending';

create index if not exists community_submissions_submitter_idx
  on public.community_catalog_submissions (submitted_by, created_at desc);

alter table public.community_catalog_submissions enable row level security;
grant select on public.community_catalog_submissions to authenticated;

create policy "Submitters and admins can read submissions"
  on public.community_catalog_submissions
  for select
  to authenticated
  using (
    (select auth.uid()) = submitted_by
    or (select public.is_app_admin())
  );

create or replace function public.submit_catalog_item(
  p_kind text,
  p_payload jsonb,
  p_target_entry_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_submission_id uuid;
  v_existing_kind text;
  v_name text;
begin
  if v_user_id is null then
    raise exception 'Sign in is required to submit catalog entries.';
  end if;
  if p_kind is null
    or p_kind not in ('grinder', 'brew_method', 'coffee_bean')
    or jsonb_typeof(p_payload) <> 'object'
    or pg_column_size(p_payload) > 8192 then
    raise exception 'Invalid catalog submission.';
  end if;

  if p_kind = 'grinder' then
    if length(trim(coalesce(p_payload ->> 'brand', ''))) = 0
      or length(trim(coalesce(p_payload ->> 'model', ''))) = 0
      or coalesce(p_payload ->> 'type', '') not in ('hand', 'electric') then
      raise exception 'A grinder submission needs a brand, model, and valid type.';
    end if;
    v_name := trim(p_payload ->> 'brand') || ' ' || trim(p_payload ->> 'model');
  else
    v_name := trim(coalesce(p_payload ->> 'name', ''));
    if length(v_name) = 0 or length(v_name) > 120 then
      raise exception 'A catalog submission needs a name of at most 120 characters.';
    end if;
    if p_kind = 'brew_method'
      and length(trim(coalesce(p_payload ->> 'method_key', ''))) = 0 then
      raise exception 'A brew method needs a method key.';
    end if;
  end if;

  if p_target_entry_id is not null then
    select kind into v_existing_kind
    from public.community_catalog_entries
    where id = p_target_entry_id;
    if v_existing_kind is distinct from p_kind then
      raise exception 'The catalog entry to update does not exist.';
    end if;
  elsif p_kind = 'grinder' and exists (
    select 1
    from public.community_catalog_entries
    where kind = 'grinder'
      and lower(payload ->> 'brand') = lower(p_payload ->> 'brand')
      and lower(payload ->> 'model') = lower(p_payload ->> 'model')
  ) then
    raise exception 'A matching grinder is already in the public catalog.';
  elsif p_kind <> 'grinder' and exists (
    select 1
    from public.community_catalog_entries
    where kind = p_kind
      and lower(payload ->> 'name') = lower(v_name)
  ) then
    raise exception 'A matching entry is already in the public catalog.';
  end if;

  if (
    select count(*)
    from public.community_catalog_submissions
    where submitted_by = v_user_id
      and status = 'pending'
      and created_at > now() - interval '1 hour'
  ) >= 10 then
    raise exception 'Too many pending submissions. Please try again later.';
  end if;

  insert into public.community_catalog_submissions (
    submitted_by, kind, target_entry_id, payload
  )
  values (v_user_id, p_kind, p_target_entry_id, p_payload)
  returning id into v_submission_id;

  return v_submission_id;
end;
$$;

revoke all on function public.submit_catalog_item(text, jsonb, uuid) from public, anon;
grant execute on function public.submit_catalog_item(text, jsonb, uuid) to authenticated;

create or replace function public.review_catalog_submission(
  p_submission_id uuid,
  p_decision text,
  p_review_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := (select auth.uid());
  v_submission public.community_catalog_submissions%rowtype;
  v_entry_id uuid;
begin
  if v_admin_id is null or not (select public.is_app_admin()) then
    raise exception 'Administrator access is required.';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.';
  end if;
  if p_decision = 'rejected' and length(trim(coalesce(p_review_note, ''))) = 0 then
    raise exception 'Provide a reason when rejecting a submission.';
  end if;

  select * into v_submission
  from public.community_catalog_submissions
  where id = p_submission_id
  for update;

  if not found or v_submission.status <> 'pending' then
    raise exception 'This submission is no longer pending review.';
  end if;

  if p_decision = 'approved' then
    if v_submission.target_entry_id is null then
      insert into public.community_catalog_entries (kind, payload, created_by)
      values (v_submission.kind, v_submission.payload, v_submission.submitted_by)
      returning id into v_entry_id;
    else
      update public.community_catalog_entries
      set payload = v_submission.payload, updated_at = now()
      where id = v_submission.target_entry_id
      returning id into v_entry_id;
    end if;
  else
    v_entry_id := v_submission.target_entry_id;
  end if;

  update public.community_catalog_submissions
  set status = p_decision,
      review_note = nullif(trim(coalesce(p_review_note, '')), ''),
      reviewed_by = v_admin_id,
      reviewed_at = now(),
      updated_at = now()
  where id = p_submission_id;

  return v_entry_id;
end;
$$;

revoke all on function public.review_catalog_submission(uuid, text, text) from public, anon;
grant execute on function public.review_catalog_submission(uuid, text, text) to authenticated;

insert into public.community_catalog_entries (kind, payload)
values
  ('brew_method', '{"method_key":"v60","name":"V60"}'::jsonb),
  ('brew_method', '{"method_key":"aeropress","name":"AeroPress"}'::jsonb),
  ('brew_method', '{"method_key":"chemex","name":"Chemex"}'::jsonb),
  ('brew_method', '{"method_key":"french-press","name":"French Press"}'::jsonb),
  ('brew_method', '{"method_key":"other","name":"Other"}'::jsonb),
  ('grinder', '{"brand":"1Zpresso","model":"K-Ultra","type":"hand"}'::jsonb),
  ('grinder', '{"brand":"1Zpresso","model":"ZP6 Special","type":"hand"}'::jsonb),
  ('grinder', '{"brand":"Comandante","model":"C40 Mk4","type":"hand"}'::jsonb),
  ('grinder', '{"brand":"KINGrinder","model":"K6","type":"hand"}'::jsonb),
  ('grinder', '{"brand":"TIMEMORE","model":"Chestnut C3","type":"hand"}'::jsonb),
  ('grinder', '{"brand":"Fellow","model":"Ode Gen 2","type":"electric"}'::jsonb),
  ('grinder', '{"brand":"DF","model":"DF64 Gen 2","type":"electric"}'::jsonb),
  ('grinder', '{"brand":"Baratza","model":"Encore ESP","type":"electric"}'::jsonb),
  ('grinder', '{"brand":"Wilfa","model":"Uniform","type":"electric"}'::jsonb)
on conflict do nothing;
