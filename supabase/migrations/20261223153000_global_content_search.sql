begin;

create or replace function public.search_family_content(
  search_query text,
  entity_types text[] default array['memories', 'recipes', 'community_posts', 'documents', 'events']::text[],
  result_limit integer default 30
)
returns table (
  id uuid,
  entity_type text,
  title text,
  content text,
  created_at timestamptz,
  score real
)
language sql
stable
security invoker
set search_path = ''
as $$
  with search_params as (
    select
      lower(btrim(search_query)) as query,
      coalesce(entity_types, array['memories', 'recipes', 'community_posts', 'documents', 'events']::text[]) as types,
      greatest(1, least(coalesce(result_limit, 30), 100)) as max_results
  ),
  matches as (
    select
      m.id,
      'memories'::text as entity_type,
      m.title,
      concat_ws(' · ', nullif(m.description, ''), nullif(m.location_name, '')) as content,
      m.created_at,
      case
        when lower(m.title) = p.query then 1.0::real
        when left(lower(m.title), char_length(p.query)) = p.query then 0.8::real
        else 0.5::real
      end as score
    from public.memories m
    cross join search_params p
    where char_length(p.query) >= 2
      and 'memories' = any(p.types)
      and (select private.is_family_member(m.family_id))
      and position(p.query in lower(concat_ws(' ', m.title, m.description, m.location_name))) > 0

    union all

    select
      r.id,
      'recipes'::text,
      r.title,
      concat_ws(' · ', nullif(r.description, ''), nullif(r.ingredients::text, '[]'), nullif(r.category, '')),
      r.created_at,
      case
        when lower(r.title) = p.query then 1.0::real
        when left(lower(r.title), char_length(p.query)) = p.query then 0.8::real
        else 0.5::real
      end
    from public.recipes r
    cross join search_params p
    where char_length(p.query) >= 2
      and 'recipes' = any(p.types)
      and (select private.is_family_member(r.family_id))
      and position(p.query in lower(concat_ws(' ', r.title, r.description, r.category, r.ingredients::text, r.steps::text))) > 0

    union all

    select
      post.id,
      'community_posts'::text,
      left(post.body, 120),
      post.body,
      post.created_at,
      case
        when left(lower(post.body), char_length(p.query)) = p.query then 0.8::real
        else 0.5::real
      end
    from public.community_posts post
    cross join search_params p
    where char_length(p.query) >= 2
      and 'community_posts' = any(p.types)
      and (select private.is_family_member(post.family_id))
      and position(p.query in lower(post.body)) > 0

    union all

    select
      d.id,
      'documents'::text,
      d.name,
      concat_ws(' · ', nullif(d.document_type, ''), array_to_string(d.tags, ', ')),
      d.created_at,
      case
        when lower(d.name) = p.query then 1.0::real
        when left(lower(d.name), char_length(p.query)) = p.query then 0.8::real
        else 0.5::real
      end
    from public.family_documents d
    cross join search_params p
    where char_length(p.query) >= 2
      and 'documents' = any(p.types)
      and (select private.is_family_member(d.family_id))
      and position(p.query in lower(concat_ws(' ', d.name, d.document_type, array_to_string(d.tags, ' ')))) > 0

    union all

    select
      e.id,
      'events'::text,
      e.title,
      concat_ws(' · ', nullif(e.description, ''), nullif(e.location_name, ''), nullif(e.category, '')),
      e.created_at,
      case
        when lower(e.title) = p.query then 1.0::real
        when left(lower(e.title), char_length(p.query)) = p.query then 0.8::real
        else 0.5::real
      end
    from public.family_events e
    cross join search_params p
    where char_length(p.query) >= 2
      and 'events' = any(p.types)
      and (select private.is_family_member(e.family_id))
      and position(p.query in lower(concat_ws(' ', e.title, e.description, e.location_name, e.category))) > 0
  )
  select matches.id, matches.entity_type, matches.title, matches.content, matches.created_at, matches.score
  from matches
  order by matches.score desc, matches.created_at desc, matches.title asc
  limit (select max_results from search_params);
$$;

revoke all on function public.search_family_content(text, text[], integer) from public, anon;
grant execute on function public.search_family_content(text, text[], integer) to authenticated;

commit;
