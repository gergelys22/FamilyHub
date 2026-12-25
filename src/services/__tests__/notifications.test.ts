import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { markAllNotificationsAsRead, saveNotificationPreferences } from '@/services/notifications';

const supabaseMock = jest.requireMock<{
  supabase: { from: jest.Mock<(table: string) => unknown> };
}>('@/lib/supabase').supabase;

describe('notification persistence', () => {
  beforeEach(() => {
    supabaseMock.from.mockReset();
  });

  it('marks only unread notifications for the requested profile as read', async () => {
    const isUnread = jest.fn(() => Promise.resolve({ error: null }));
    const profileFilter = jest.fn(() => ({ is: isUnread }));
    const update = jest.fn(() => ({ eq: profileFilter }));
    supabaseMock.from.mockReturnValue({ update });

    await markAllNotificationsAsRead('profile-1');

    expect(supabaseMock.from).toHaveBeenCalledWith('app_notifications');
    expect(update).toHaveBeenCalledWith({ read_at: expect.any(String) });
    expect(profileFilter).toHaveBeenCalledWith('target_profile_id', 'profile-1');
    expect(isUnread).toHaveBeenCalledWith('read_at', null);
  });

  it('persists notification settings with their profile conflict key', async () => {
    const upsert = jest.fn(() => Promise.resolve({ error: null }));
    supabaseMock.from.mockReturnValue({ upsert });
    const settings = {
      profile_id: 'profile-1',
      family_id: 'family-1',
      enabled_types: ['event'],
      muted_member_ids: ['profile-2'],
      quiet_start: 22,
      quiet_end: 7,
    };

    await saveNotificationPreferences(settings);

    expect(supabaseMock.from).toHaveBeenCalledWith('family_notification_preferences');
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining(settings),
      { onConflict: 'profile_id' },
    );
  });

  it('surfaces preference save failures', async () => {
    supabaseMock.from.mockReturnValue({
      upsert: jest.fn(() => Promise.resolve({ error: new Error('Save failed') })),
    });

    await expect(
      saveNotificationPreferences({
        profile_id: 'profile-1',
        family_id: 'family-1',
        enabled_types: [],
        muted_member_ids: [],
        quiet_start: null,
        quiet_end: null,
      }),
    ).rejects.toThrow('Save failed');
  });
});
