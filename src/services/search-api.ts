
import { supabase } from '@/lib/supabase';
import type { SearchEntityType, SearchRequest, SearchResponse, SearchResult } from './search-type';

export async function searchGlobal(
  params: SearchRequest,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const query = params.query.trim();
  if (query.length < 2) return { query, results: [], total: 0 };

  const types: SearchEntityType[] = params.types ?? [
    'memories',
    'recipes',
    'community_posts',
    'documents',
    'events',
  ];
  if (types.length === 0) return { query, results: [], total: 0 };

  const { data, error } = await supabase
    .rpc('search_family_content', {
      search_query: query,
      entity_types: types,
      result_limit: Math.max(1, Math.min(params.limit ?? 30, 100)),
    })
    .abortSignal(signal ?? new AbortController().signal);

  if (error) throw new Error(error.message);
  const results = ((data ?? []) as Omit<SearchResult, 'entity_id'>[]).map((result) => ({
    ...result,
    entity_id: result.id,
  }));
  return { query, results, total: results.length };
}

