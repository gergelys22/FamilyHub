
import { useEffect, useState } from 'react';

import { searchGlobal } from '@/services/search-api';

import type { SearchEntityType, SearchResult } from '@/services/search-type';

interface SearchOptions {
  debounceMs?: number;
  limit?: number;
}

export function useGlobalSearch(
  query: string,
  types: SearchEntityType[],
  options: SearchOptions = {}
) {
  const [searchState, setSearchState] = useState<{
    query: string;
    typesKey: string;
    results: SearchResult[];
    loading: boolean;
    error: string | null;
  }>({ query: '', typesKey: '', results: [], loading: false, error: null });

  const debounceMs = options.debounceMs ?? 300;
  const limit = options.limit ?? 30;
  const normalizedQuery = query.trim();
  const typesKey = types.join(',');

  useEffect(() => {
    if (normalizedQuery.length < 2 || types.length === 0) return;

    const controller = new AbortController();

    const timeout = setTimeout(async () => {
      try {
        const response = await searchGlobal(
          {
            query: normalizedQuery,
            types,
            limit,
          },
          controller.signal
        );

        if (!controller.signal.aborted) {
          setSearchState({
            query: normalizedQuery,
            typesKey,
            results: response.results,
            loading: false,
            error: null,
          });
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setSearchState({
            query: normalizedQuery,
            typesKey,
            results: [],
            loading: false,
            error: err instanceof Error ? err.message : 'A keresés nem sikerült.',
          });
        }
      }
    }, debounceMs);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [
    normalizedQuery,
    types,
    typesKey,
    debounceMs,
    limit,
  ]);

  const currentQuery = searchState.query === normalizedQuery && searchState.typesKey === typesKey;
  return {
    results: currentQuery ? searchState.results : [],
    loading: normalizedQuery.length >= 2 && types.length > 0 && (!currentQuery || searchState.loading),
    error: currentQuery ? searchState.error : null,
  };
}
