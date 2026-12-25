import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { setPostReaction } from '@/services/community';

const supabaseMock = jest.requireMock<{
  supabase: { from: jest.Mock<(table: string) => unknown> };
}>('@/lib/supabase').supabase;

describe('setPostReaction', () => {
  beforeEach(() => {
    supabaseMock.from.mockReset();
  });

  it('upserts the selected reaction by the existing post/profile key', async () => {
    const upsert = jest.fn(() => Promise.resolve({ error: null }));
    supabaseMock.from.mockReturnValue({ upsert });

    await setPostReaction('post-1', 'profile-1', 'hug');

    expect(supabaseMock.from).toHaveBeenCalledWith('community_reactions');
    expect(upsert).toHaveBeenCalledWith(
      { post_id: 'post-1', profile_id: 'profile-1', reaction_type: 'hug' },
      { onConflict: 'post_id,profile_id' },
    );
  });

  it('removes the current profile reaction when the selected type is cleared', async () => {
    const finalQuery = Promise.resolve({ error: null });
    const matchProfile = jest.fn().mockReturnValue(finalQuery);
    const matchPost = jest.fn().mockReturnValue({ eq: matchProfile });
    const deleteReaction = jest.fn().mockReturnValue({ eq: matchPost });
    supabaseMock.from.mockReturnValue({ delete: deleteReaction });

    await setPostReaction('post-1', 'profile-1', null);

    expect(deleteReaction).toHaveBeenCalledTimes(1);
    expect(matchPost).toHaveBeenCalledWith('post_id', 'post-1');
    expect(matchProfile).toHaveBeenCalledWith('profile_id', 'profile-1');
  });

  it('surfaces database errors instead of reporting a successful save', async () => {
    const upsert = jest.fn(() => Promise.resolve({ error: new Error('Write failed') }));
    supabaseMock.from.mockReturnValue({ upsert });

    await expect(setPostReaction('post-1', 'profile-1', 'love')).rejects.toThrow('Write failed');
  });
});
