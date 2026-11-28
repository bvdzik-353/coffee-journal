-- Cleanup community + personal recipe and grinder data.

delete from public.community_catalog_submissions
where kind in ('recipe', 'grinder');

delete from public.community_catalog_entries
where kind in ('recipe', 'grinder');

delete from public.user_records
where record_type in ('recipes', 'grinders');
