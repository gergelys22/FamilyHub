import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  SCHOOL_ICAL_FUNCTION,
  subscribeToSchoolCalendar,
  syncSchoolCalendar,
} from '@/services/school-ical';

const supabaseMock = jest.requireMock<{
  supabase: { functions: { invoke: jest.Mock<(name: string, options: unknown) => Promise<unknown>> } };
}>('@/lib/supabase').supabase;

describe('school calendar sync', () => {
  beforeEach(() => {
    supabaseMock.functions.invoke.mockReset();
  });

  it('sends a normalized subscription request to the sync function', async () => {
    supabaseMock.functions.invoke.mockResolvedValue({
      data: { lessons: 4, events: 2 },
      error: null,
    });

    await expect(
      subscribeToSchoolCalendar({
        familyId: 'family-1',
        childProfileId: 'child-1',
        url: 'https://school.example/calendar.ics',
        label: 'Iskola',
      }),
    ).resolves.toEqual({ lessons: 4, events: 2 });

    expect(supabaseMock.functions.invoke).toHaveBeenCalledWith(SCHOOL_ICAL_FUNCTION, {
      body: {
        action: 'subscribe',
        family_id: 'family-1',
        child_profile_id: 'child-1',
        url: 'https://school.example/calendar.ics',
        label: 'Iskola',
      },
    });
  });

  it('surfaces service errors instead of presenting a successful sync', async () => {
    supabaseMock.functions.invoke.mockResolvedValue({
      data: null,
      error: { message: 'Sync failed' },
    });

    await expect(syncSchoolCalendar('subscription-1')).rejects.toThrow('Sync failed');
  });
});
