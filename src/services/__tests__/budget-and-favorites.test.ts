import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createBudgetTransaction } from '@/services/budget';
import { setFavorite } from '@/services/favorites';

const supabaseMock = jest.requireMock<{
  supabase: { from: jest.Mock<(table: string) => unknown> };
}>('@/lib/supabase').supabase;

describe('budget transactions', () => {
  beforeEach(() => {
    supabaseMock.from.mockReset();
  });

  it('normalizes optional fields before saving a family expense', async () => {
    const transaction = { id: 'transaction-1', amount_cents: 1299 };
    const single = jest.fn(() => Promise.resolve({ data: transaction, error: null }));
    const select = jest.fn(() => ({ single }));
    const insert = jest.fn(() => ({ select }));
    supabaseMock.from.mockReturnValue({ insert });

    await expect(
      createBudgetTransaction({
        familyId: 'family-1',
        profileId: 'profile-1',
        title: '  Bevásárlás  ',
        description: '   ',
        category: 'food',
        amountCents: 1299,
        spentAt: '2026-12-25',
      }),
    ).resolves.toBe(transaction);

    expect(supabaseMock.from).toHaveBeenCalledWith('family_budget_transactions');
    expect(insert).toHaveBeenCalledWith({
      family_id: 'family-1',
      created_by_profile_id: 'profile-1',
      paid_by_profile_id: 'profile-1',
      title: 'Bevásárlás',
      description: null,
      category: 'food',
      amount_cents: 1299,
      spent_at: '2026-12-25',
      split: {},
    });
  });

  it('surfaces errors from the transaction insert', async () => {
    const single = jest.fn(() =>
      Promise.resolve({ data: null, error: new Error('Budget unavailable') }),
    );
    const select = jest.fn(() => ({ single }));
    const insert = jest.fn(() => ({ select }));
    supabaseMock.from.mockReturnValue({ insert });

    await expect(
      createBudgetTransaction({
        familyId: 'family-1',
        profileId: 'profile-1',
        title: 'Élelmiszer',
        category: 'food',
        amountCents: 100,
        spentAt: '2026-12-25',
      }),
    ).rejects.toThrow('Budget unavailable');
  });
});

describe('favorite persistence', () => {
  beforeEach(() => {
    supabaseMock.from.mockReset();
  });

  it('saves a favorite using the profile/type/item conflict key', async () => {
    const upsert = jest.fn(() => Promise.resolve({ error: null }));
    supabaseMock.from.mockReturnValue({ upsert });

    await setFavorite('profile-1', 'recipe', 'recipe-1', true);

    expect(supabaseMock.from).toHaveBeenCalledWith('favorites');
    expect(upsert).toHaveBeenCalledWith(
      { profile_id: 'profile-1', item_type: 'recipe', item_id: 'recipe-1' },
      { onConflict: 'profile_id,item_type,item_id' },
    );
  });

  it('deletes only the selected profile and item favorite', async () => {
    const query = { eq: jest.fn() };
    query.eq
      .mockReturnValueOnce(query)
      .mockReturnValueOnce(query)
      .mockReturnValueOnce(Promise.resolve({ error: null }));
    const deleteFavorite = jest.fn(() => ({ eq: query.eq }));
    supabaseMock.from.mockReturnValue({ delete: deleteFavorite });

    await setFavorite('profile-1', 'post', 'post-1', false);

    expect(query.eq.mock.calls).toEqual([
      ['profile_id', 'profile-1'],
      ['item_type', 'post'],
      ['item_id', 'post-1'],
    ]);
  });
});
