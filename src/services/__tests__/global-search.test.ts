import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { searchGlobal } from '@/services/search-api';

const supabaseMock = jest.requireMock<{
  supabase: {
    rpc: jest.Mock<
      (name: string, params: Record<string, unknown>) => {
        abortSignal: jest.Mock<(signal: AbortSignal) => Promise<unknown>>;
      }
    >;
  };
}>('@/lib/supabase').supabase;

function createRpcResponse(data: unknown, error: unknown) {
  const abortSignal = jest
    .fn<(signal: AbortSignal) => Promise<unknown>>()
    .mockResolvedValue({ data, error });
  supabaseMock.rpc.mockReturnValue({ abortSignal });
  return abortSignal;
}

describe('searchGlobal', () => {
  beforeEach(() => {
    supabaseMock.rpc.mockReset();
  });

  it('skips backend requests for queries shorter than two characters', async () => {
    await expect(searchGlobal({ query: ' a ' })).resolves.toEqual({
      query: 'a',
      results: [],
      total: 0,
    });
    expect(supabaseMock.rpc).not.toHaveBeenCalled();
  });

  it('passes normalized query, all content categories, a bounded limit and cancellation', async () => {
    const signal = new AbortController().signal;
    const abortSignal = createRpcResponse(
      [{ id: 'memory-1', entity_type: 'memories', title: 'Nyár', content: '', created_at: '2026-01-01', score: 1 }],
      null,
    );

    const response = await searchGlobal({ query: '  nyár  ', limit: 150 }, signal);

    expect(supabaseMock.rpc).toHaveBeenCalledWith('search_family_content', {
      search_query: 'nyár',
      entity_types: ['memories', 'recipes', 'community_posts', 'documents', 'events'],
      result_limit: 100,
    });
    expect(abortSignal).toHaveBeenCalledWith(signal);
    expect(response.results[0]?.entity_id).toBe('memory-1');
    expect(response.total).toBe(1);
  });

  it('clamps a requested limit to at least one and supports category filters', async () => {
    createRpcResponse([], null);

    await searchGlobal({ query: 'ok', types: ['events'], limit: 0 });

    expect(supabaseMock.rpc).toHaveBeenCalledWith('search_family_content', {
      search_query: 'ok',
      entity_types: ['events'],
      result_limit: 1,
    });
  });

  it('skips backend requests when no categories are selected', async () => {
    await expect(searchGlobal({ query: 'ok', types: [] })).resolves.toEqual({
      query: 'ok',
      results: [],
      total: 0,
    });
    expect(supabaseMock.rpc).not.toHaveBeenCalled();
  });

  it('surfaces backend errors', async () => {
    createRpcResponse(null, { message: 'Search unavailable' });

    await expect(searchGlobal({ query: 'family' })).rejects.toThrow('Search unavailable');
  });
});
