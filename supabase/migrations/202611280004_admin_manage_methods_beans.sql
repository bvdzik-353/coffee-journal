-- Admin management of community brew methods and coffee beans.

create or replace function public.admin_update_community_method(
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
  if length(trim(coalesce(p_payload ->> 'name', ''))) = 0
    or length(trim(coalesce(p_payload ->> 'method_key', ''))) = 0 then
    raise exception 'A brew method needs both a name and a method key.';
  end if;

  update public.community_catalog_entries
  set payload = p_payload,
      updated_at = now()
  where id = p_entry_id;
end;
$$;

revoke all on function public.admin_update_community_method(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_community_method(uuid, jsonb) to authenticated;

create or replace function public.admin_update_community_bean(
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
  if length(trim(coalesce(p_payload ->> 'name', ''))) = 0 then
    raise exception 'A coffee entry needs a name.';
  end if;

  update public.community_catalog_entries
  set payload = p_payload,
      updated_at = now()
  where id = p_entry_id;
end;
$$;

revoke all on function public.admin_update_community_bean(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_community_bean(uuid, jsonb) to authenticated;
