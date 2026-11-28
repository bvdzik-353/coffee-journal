-- Community coffee ratings with global average.

create table if not exists public.community_coffee_ratings (
  id uuid primary key default gen_random_uuid(),
  coffee_entry_id uuid not null references public.community_catalog_entries (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  rating numeric not null check (rating >= 1 and rating <= 5),
  note text,
  created_at timestamptz not null default now(),
  unique (coffee_entry_id, user_id)
);

create index if not exists community_coffee_ratings_coffee_entry_idx
  on public.community_coffee_ratings (coffee_entry_id, created_at desc);

alter table public.community_coffee_ratings enable row level security;

create or replace function public.submit_community_coffee_rating(
  p_coffee_entry_id uuid,
  p_rating numeric,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'Sign in is required to rate community coffees.';
  end if;
  if p_coffee_entry_id is null or not exists (
    select 1
    from public.community_catalog_entries
    where id = p_coffee_entry_id
  ) then
    raise exception 'The community coffee entry does not exist.';
  end if;
  if p_rating is null or not (p_rating >= 1 and p_rating <= 5) then
    raise exception 'The rating must be between 1 and 5.';
  end if;

  insert into public.community_coffee_ratings (coffee_entry_id, user_id, rating, note)
  values (p_coffee_entry_id, v_user_id, p_rating, p_note);
end;
$$;

revoke all on function public.submit_community_coffee_rating(uuid, numeric, text) from public, anon;
grant execute on function public.submit_community_coffee_rating(uuid, numeric, text) to authenticated;

create or replace function public.get_community_coffee_ratings(
  p_coffee_entry_id uuid
)
returns table (
  id uuid,
  user_id uuid,
  rating numeric,
  note text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select id, user_id, rating, note, created_at
  from public.community_coffee_ratings
  where coffee_entry_id = p_coffee_entry_id;
$$;

revoke all on function public.get_community_coffee_ratings(uuid) from public, anon;
grant execute on function public.get_community_coffee_ratings(uuid) to authenticated;

create or replace function public.get_community_coffee_average(
  p_coffee_entry_id uuid
)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(avg(rating), 0) from public.community_coffee_ratings where coffee_entry_id = p_coffee_entry_id;
$$;

revoke all on function public.get_community_coffee_average(uuid) from public, anon;
grant execute on function public.get_community_coffee_average(uuid) to authenticated;
