import { describe, expect, it } from '@jest/globals';
import { endOfDay, startOfDay } from '@/services/dashboard';
import { describeChatMessage, kindFromMimeType, type ChatAttachment } from '@/services/chat';
import { favoriteKey } from '@/services/favorites';
import { isFileSubscription, type SchoolCalendarSubscription } from '@/services/school-ical';
import { getSummaryRange } from '@/services/weekly-summary';
import { formatPickerValue, parseLocalDateTime } from '@/utils/event-date-time';

function attachment(kind: ChatAttachment['kind']): ChatAttachment {
  return {
    id: 'attachment-1',
    message_id: 'message-1',
    kind,
    storage_path: 'family/file',
    file_name: 'report.pdf',
    mime_type: null,
    size_bytes: 1,
    duration_ms: null,
  };
}

describe('chat helpers', () => {
  const mimeCases: [string | null, string][] = [
    ['image/png', 'image'],
    ['video/mp4', 'video'],
    ['audio/mpeg', 'audio'],
    ['application/pdf', 'document'],
    [null, 'document'],
  ];
  it.each(mimeCases)('classifies %s as %s', (mimeType, kind) => {
    expect(kindFromMimeType(mimeType)).toBe(kind);
  });

  const attachmentCases: [ChatAttachment['kind'], string][] = [
    ['image', 'Fotó'],
    ['video', 'Videó'],
    ['audio', 'Hangüzenet'],
    ['document', 'report.pdf'],
  ];
  it.each(attachmentCases)('describes a %s attachment', (kind, expected) => {
    expect(
      describeChatMessage({
        body: '',
        attachments: [attachment(kind)],
      }),
    ).toBe(expected);
  });

  it('prefers message text and returns an empty preview without content', () => {
    expect(describeChatMessage({ body: ' Szia! ', attachments: [] })).toBe(' Szia! ');
    expect(describeChatMessage({ body: '', attachments: [] })).toBe('');
  });
});

describe('calendar and date helpers', () => {
  it('starts a weekday summary today and ends at the exclusive date seven days later', () => {
    const { from, to, isNextWeek } = getSummaryRange(new Date(2026, 11, 23, 16, 30));

    expect(from).toEqual(new Date(2026, 11, 23));
    expect(to).toEqual(new Date(2026, 11, 30));
    expect(isNextWeek).toBe(false);
  });

  it('starts next week on Monday when called on Sunday, including across year boundaries', () => {
    const { from, to, isNextWeek } = getSummaryRange(new Date(2026, 11, 27, 9));

    expect(from).toEqual(new Date(2026, 11, 28));
    expect(to).toEqual(new Date(2027, 0, 4));
    expect(isNextWeek).toBe(true);
  });

  it('returns local day boundaries without mutating the input date', () => {
    const input = new Date(2026, 1, 28, 13, 24, 56, 789);

    expect(startOfDay(input)).toEqual(new Date(2026, 1, 28, 0, 0, 0, 0));
    expect(endOfDay(input)).toEqual(new Date(2026, 1, 28, 23, 59, 59, 999));
    expect(input).toEqual(new Date(2026, 1, 28, 13, 24, 56, 789));
  });

  it('recognizes only file-backed school calendar subscriptions', () => {
    const subscription: SchoolCalendarSubscription = {
      id: 'subscription-1',
      family_id: 'family-1',
      child_profile_id: 'child-1',
      url: 'file://calendar.ics',
      label: null,
      last_synced_at: null,
      last_error: null,
      last_count: null,
    };
    expect(isFileSubscription(subscription)).toBe(true);
    expect(isFileSubscription({ ...subscription, url: 'https://example.com/calendar.ics' })).toBe(false);
  });

  it('parses local date/time values and rejects impossible calendar dates', () => {
    expect(parseLocalDateTime('2028-02-29', '08:45')).toEqual(
      new Date(2028, 1, 29, 8, 45),
    );
    expect(parseLocalDateTime('2027-02-29', '08:45')).toBeNull();
    expect(parseLocalDateTime('2028-02-29', '24:00')).toBeNull();
    expect(parseLocalDateTime('28-02-2028', '08:45')).toBeNull();
  });

  it('formats picker dates and times using local fields', () => {
    const date = new Date(2028, 1, 29, 8, 5);

    expect(formatPickerValue(date, 'date')).toBe('2028-02-29');
    expect(formatPickerValue(date, 'time')).toBe('08:05');
  });
});

describe('favorites', () => {
  it.each(['memory', 'recipe', 'post'] as const)('builds a stable key for %s', (type) => {
    expect(favoriteKey(type, 'item-42')).toBe(`${type}:item-42`);
  });
});
