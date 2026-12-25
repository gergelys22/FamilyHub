import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { acceptFamilyInvite, getMyFamilyInvites } from '@/services/family-invites';

const supabaseMock = jest.requireMock<{
  supabase: { rpc: jest.Mock<(name: string, params?: Record<string, unknown>) => Promise<unknown>> };
}>('@/lib/supabase').supabase;

describe('family invitations', () => {
  beforeEach(() => {
    supabaseMock.rpc.mockReset();
  });

  it('maps invite RPC rows into the application invite shape', async () => {
    supabaseMock.rpc.mockResolvedValue({
      data: [{
        invite_id: 'invite-1',
        family_id: 'family-1',
        family_name: 'Család',
        intended_role: 'dependent',
      }],
      error: null,
    });

    await expect(getMyFamilyInvites()).resolves.toEqual([{
      id: 'invite-1',
      family_id: 'family-1',
      family_name: 'Család',
      intended_role: 'dependent',
    }]);
    expect(supabaseMock.rpc).toHaveBeenCalledWith('get_my_family_invites');
  });

  it('returns the family identifier after accepting an invite', async () => {
    supabaseMock.rpc.mockResolvedValue({ data: 'family-1', error: null });

    await expect(acceptFamilyInvite('invite-1')).resolves.toBe('family-1');
    expect(supabaseMock.rpc).toHaveBeenCalledWith('accept_family_invite', {
      target_invite_id: 'invite-1',
    });
  });

  it('rejects an invalid acceptance response', async () => {
    supabaseMock.rpc.mockResolvedValue({ data: null, error: null });

    await expect(acceptFamilyInvite('invite-1')).rejects.toThrow('elfogadása nem sikerült');
  });
});
