-- Admin management of approved community catalog entries (recipes).

create or replace function public.admin_update_community_entry(
  p_entry_id uuid,
  p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := (select auth.uid());
begin
  if v_admin_id is null or not (select public.is_app_admin()) then
    raise exception 'Administrator access is required.';
  end if;

  if p_entry_id is null or not exists (
    select 1
    from public.community_catalog_entries
    where id = p_entry_id
  ) then
    raise exception 'The catalog entry to update does not exist.';
  end if;

  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Invalid catalog entry payload.';
  end if;

  if (p_payload ->> 'baseCoffeeGrams') is null
    or (p_payload ->> 'baseWaterGrams') is null
    or not ((p_payload ->> 'baseCoffeeGrams')::numeric > 0)
    or not ((p_payload ->> 'baseWaterGrams')::numeric > 0) then
    raise exception 'A recipe entry needs positive coffee and water amounts.';
  end if;
  if jsonb_typeof(p_payload -> 'steps') <> 'array'
    or jsonb_array_length(p_payload -> 'steps') = 0 then
    raise exception 'A recipe entry needs at least one step.';
  end if;

  update public.community_catalog_entries
  set payload = p_payload,
      updated_at = now()
  where id = p_entry_id;
end;
$$;

revoke all on function public.admin_update_community_entry(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_community_entry(uuid, jsonb) to authenticated;

create or replace function public.admin_delete_community_entry(
  p_entry_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid := (select auth.uid());
begin
  if v_admin_id is null or not (select public.is_app_admin()) then
    raise exception 'Administrator access is required.';
  end if;

  if p_entry_id is null or not exists (
    select 1
    from public.community_catalog_entries
    where id = p_entry_id
  ) then
    raise exception 'The catalog entry to delete does not exist.';
  end if;

  delete from public.community_catalog_entries
  where id = p_entry_id;
end;
$$;

revoke all on function public.admin_delete_community_entry(uuid) from public, anon;
grant execute on function public.admin_delete_community_entry(uuid) to authenticated;
