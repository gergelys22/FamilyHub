import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { updateFamilyTask } from '@/services/tasks-manage';
import { saveSafetyProfile } from '@/services/safety';

jest.mock('@/services/activity', () => ({
  createActivityLog: jest.fn(() => Promise.resolve()),
}));

const supabaseMock = jest.requireMock<{
  supabase: { from: jest.Mock<(table: string) => unknown> };
}>('@/lib/supabase').supabase;
const activityMock = jest.requireMock<{
  createActivityLog: jest.Mock<(input: Record<string, unknown>) => Promise<unknown>>;
}>('@/services/activity');

describe('family safety profile', () => {
  beforeEach(() => {
    supabaseMock.from.mockReset();
    activityMock.createActivityLog.mockClear();
  });

  it('cleans optional medical fields and logs a successful update', async () => {
    const profile = { id: 'safety-1', family_id: 'family-1' };
    const single = jest.fn(() => Promise.resolve({ data: profile, error: null }));
    const select = jest.fn(() => ({ single }));
    const upsert = jest.fn(() => ({ select }));
    supabaseMock.from.mockReturnValue({ upsert });

    await expect(
      saveSafetyProfile({
        familyId: 'family-1',
        profileId: 'profile-1',
        bloodType: '  A+  ',
        allergies: ['pollen'],
        doctorName: '  Dr. Example  ',
        restricted: true,
      }),
    ).resolves.toBe(profile);

    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        family_id: 'family-1',
        profile_id: 'profile-1',
        blood_type: 'A+',
        allergies: ['pollen'],
        medical_conditions: null,
        doctor_name: 'Dr. Example',
        restricted: true,
      }),
      { onConflict: 'family_id,profile_id' },
    );
    expect(activityMock.createActivityLog).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'safety_profile_updated' }),
    );
  });
});

describe('family task updates', () => {
  beforeEach(() => {
    supabaseMock.from.mockReset();
  });

  it('normalizes task fields before updating', async () => {
    const select = jest.fn(() => Promise.resolve({ data: [{ id: 'task-1' }], error: null }));
    const match = jest.fn(() => ({ select }));
    const update = jest.fn(() => ({ eq: match }));
    supabaseMock.from.mockReturnValue({ update });

    await expect(
      updateFamilyTask('task-1', {
        title: '  Bevásárlás  ',
        detail: '  ',
        quantity: '  ',
        assignedToProfileId: null,
        dueAt: null,
      }),
    ).resolves.toBeUndefined();

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Bevásárlás',
        detail: null,
        quantity: null,
        assigned_to_profile_id: null,
        due_at: null,
      }),
    );
    expect(match).toHaveBeenCalledWith('id', 'task-1');
  });

  it('surfaces a no-row RLS update as a permission error', async () => {
    const select = jest.fn(() => Promise.resolve({ data: [], error: null }));
    const match = jest.fn(() => ({ select }));
    supabaseMock.from.mockReturnValue({ update: jest.fn(() => ({ eq: match })) });

    await expect(
      updateFamilyTask('task-1', {
        title: 'Teendő',
        detail: '',
        quantity: '',
        assignedToProfileId: null,
        dueAt: null,
      }),
    ).rejects.toThrow('nincs jogosultságod');
  });
});
