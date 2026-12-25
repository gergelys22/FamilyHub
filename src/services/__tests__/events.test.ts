import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createFamilyEvent } from '@/services/events';

jest.mock('@/services/activity', () => ({
  createActivityLog: jest.fn(() => Promise.resolve()),
}));

const supabaseMock = jest.requireMock<{
  supabase: { rpc: jest.Mock<(name: string, params: Record<string, unknown>) => Promise<unknown>> };
}>('@/lib/supabase').supabase;
const activityMock = jest.requireMock<{
  createActivityLog: jest.Mock<(input: Record<string, unknown>) => Promise<unknown>>;
}>('@/services/activity');

describe('createFamilyEvent', () => {
  beforeEach(() => {
    supabaseMock.rpc.mockReset();
    activityMock.createActivityLog.mockClear();
  });

  it('normalizes event data and records an activity after creation succeeds', async () => {
    supabaseMock.rpc.mockResolvedValue({ data: 'event-1', error: null });
    const startsAt = new Date('2026-12-27T10:00:00.000Z');

    await expect(
      createFamilyEvent({
        familyId: 'family-1',
        title: '  Születésnap  ',
        description: '  Ünneplés  ',
        location: '  Otthon  ',
        category: 'birthday',
        startsAt,
      }),
    ).resolves.toBe('event-1');

    expect(supabaseMock.rpc).toHaveBeenCalledWith('create_family_event', {
      target_family_id: 'family-1',
      event_title: 'Születésnap',
      event_description: 'Ünneplés',
      event_location: 'Otthon',
      event_location_latitude: null,
      event_location_longitude: null,
      event_category: 'birthday',
      event_starts_at: startsAt.toISOString(),
      event_ends_at: null,
    });
    expect(activityMock.createActivityLog).toHaveBeenCalledWith(
      expect.objectContaining({
        familyId: 'family-1',
        type: 'event_created',
        entityId: 'event-1',
      }),
    );
  });

  it('does not report success or write activity when the database rejects the event', async () => {
    supabaseMock.rpc.mockResolvedValue({
      data: null,
      error: { message: 'Event rejected' },
    });

    await expect(
      createFamilyEvent({
        familyId: 'family-1',
        title: 'Esemény',
        description: '',
        location: '',
        category: 'family',
        startsAt: new Date('2026-12-27T10:00:00.000Z'),
      }),
    ).rejects.toThrow('Event rejected');
    expect(activityMock.createActivityLog).not.toHaveBeenCalled();
  });
});
