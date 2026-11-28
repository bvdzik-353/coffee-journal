-- Extend the shared community catalog with recipes.
-- Reuses community_catalog_entries / community_catalog_submissions with kind = 'recipe'.

alter table public.community_catalog_entries
  drop constraint if exists community_catalog_entries_kind_check;
alter table public.community_catalog_entries
  add constraint community_catalog_entries_kind_check
  check (kind in ('grinder', 'brew_method', 'coffee_bean', 'recipe'));

alter table public.community_catalog_submissions
  drop constraint if exists community_catalog_submissions_kind_check;
alter table public.community_catalog_submissions
  add constraint community_catalog_submissions_kind_check
  check (kind in ('grinder', 'brew_method', 'coffee_bean', 'recipe'));

create unique index if not exists community_recipes_name_author_unique
  on public.community_catalog_entries ((lower(payload ->> 'name')), (lower(coalesce(payload ->> 'author', ''))))
  where kind = 'recipe';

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
    or p_kind not in ('grinder', 'brew_method', 'coffee_bean', 'recipe')
    or jsonb_typeof(p_payload) <> 'object'
    or pg_column_size(p_payload) > 16384 then
    raise exception 'Invalid catalog submission.';
  end if;

  if p_kind = 'grinder' then
    if length(trim(coalesce(p_payload ->> 'brand', ''))) = 0
      or length(trim(coalesce(p_payload ->> 'model', ''))) = 0
      or coalesce(p_payload ->> 'type', '') not in ('hand', 'electric') then
      raise exception 'A grinder submission needs a brand, model, and valid type.';
    end if;
    v_name := trim(p_payload ->> 'brand') || ' ' || trim(p_payload ->> 'model');
  elsif p_kind = 'recipe' then
    v_name := trim(coalesce(p_payload ->> 'name', ''));
    if length(v_name) = 0 or length(v_name) > 120 then
      raise exception 'A recipe submission needs a name of at most 120 characters.';
    end if;
    if jsonb_typeof(p_payload -> 'steps') <> 'array'
      or jsonb_array_length(p_payload -> 'steps') = 0 then
      raise exception 'A recipe submission needs at least one step.';
    end if;
    if (p_payload ->> 'baseCoffeeGrams') is null
      or (p_payload ->> 'baseWaterGrams') is null
      or not ((p_payload ->> 'baseCoffeeGrams')::numeric > 0)
      or not ((p_payload ->> 'baseWaterGrams')::numeric > 0) then
      raise exception 'A recipe submission needs positive coffee and water amounts.';
    end if;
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
  elsif p_kind = 'recipe' and exists (
    select 1
    from public.community_catalog_entries
    where kind = 'recipe'
      and lower(payload ->> 'name') = lower(v_name)
      and lower(coalesce(payload ->> 'author', '')) = lower(coalesce(p_payload ->> 'author', ''))
  ) then
    raise exception 'A matching recipe is already in the public catalog.';
  elsif p_kind <> 'grinder' and p_kind <> 'recipe' and exists (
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