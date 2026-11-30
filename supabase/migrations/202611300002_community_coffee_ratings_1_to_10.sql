-- Community coffee ratings: scale 1..5 -> 1..10, rescale legacy ratings x2,
-- allow editing own rating (upsert).
-- NOTE: backup public.community_coffee_ratings before running.

-- 1) drop old 1..5 check first (new values 2..10 would violate it)
alter table public.community_coffee_ratings
  drop constraint if exists community_coffee_ratings_rating_check;

-- 2) rescale legacy ratings onto the 1..10 scale (rating x2; old 1..5 stays valid)
update public.community_coffee_ratings set rating = rating * 2;

-- 3) new 1..10 check
alter table public.community_coffee_ratings
  add constraint community_coffee_ratings_rating_check check (rating >= 1 and rating <= 10);

-- 4) upsert: rating again updates your own rating instead of failing on unique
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
  if p_rating is null or not (p_rating >= 1 and p_rating <= 10) then
    raise exception 'The rating must be between 1 and 10.';
  end if;

  insert into public.community_coffee_ratings (coffee_entry_id, user_id, rating, note)
  values (p_coffee_entry_id, v_user_id, p_rating, p_note)
  on conflict (coffee_entry_id, user_id)
  do update set rating = excluded.rating, note = excluded.note;
end;
$$;

-- grants for the replaced function are preserved, but re-assert them
revoke all on function public.submit_community_coffee_rating(uuid, numeric, text) from public, anon;
grant execute on function public.submit_community_coffee_rating(uuid, numeric, text) to authenticated;
