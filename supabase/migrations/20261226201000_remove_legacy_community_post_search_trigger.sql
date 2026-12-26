begin;

drop trigger if exists posts_search_sync on public.community_posts;

commit;
