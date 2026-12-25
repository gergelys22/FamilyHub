import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createFamily } from '@/services/families';

const supabaseMock = jest.requireMock<{
  supabase: {
    rpc: jest.Mock<(name: string, params: Record<string, unknown>) => Promise<unknown>>;
  };
}>('@/lib/supabase').supabase;

describe('createFamily', () => {
  beforeEach(() => {
    supabaseMock.rpc.mockReset();
  });

  it('rejects names shorter than two trimmed characters before contacting Supabase', async () => {
    await expect(createFamily(' A ')).rejects.toThrow('legalább 2 karakter');
    expect(supabaseMock.rpc).not.toHaveBeenCalled();
  });

  it('trims the family name and returns the created identifier', async () => {
    supabaseMock.rpc.mockResolvedValue({ data: 'family-1', error: null });

    await expect(createFamily('  Családunk  ')).resolves.toBe('family-1');
    expect(supabaseMock.rpc).toHaveBeenCalledWith('create_family', {
      family_name: 'Családunk',
    });
  });

  it('surfaces RPC errors and rejects invalid response shapes', async () => {
    supabaseMock.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'Permission denied' },
    });
    await expect(createFamily('Család')).rejects.toThrow('Permission denied');

    supabaseMock.rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(createFamily('Család')).rejects.toThrow('érvényes azonosítót');
  });
});
