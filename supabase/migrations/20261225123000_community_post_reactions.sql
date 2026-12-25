begin;

alter table public.community_reactions
  add column if not exists reaction_type text not null default 'love';

alter table public.community_reactions
  drop constraint if exists community_reactions_reaction_type_check;

alter table public.community_reactions
  add constraint community_reactions_reaction_type_check
  check (reaction_type in ('like', 'love', 'sad', 'hug', 'angry'));

grant update on table public.community_reactions to authenticated;

drop policy if exists community_reactions_update on public.community_reactions;
create policy community_reactions_update on public.community_reactions
  for update to authenticated
  using (
    profile_id = (select private.current_profile_id())
    and exists (
      select 1 from public.community_posts p
      where p.id = community_reactions.post_id
        and (select private.is_family_member(p.family_id))
    )
  )
  with check (
    profile_id = (select private.current_profile_id())
    and exists (
      select 1 from public.community_posts p
      where p.id = community_reactions.post_id
        and (select private.is_family_member(p.family_id))
    )
  );

commit;
