import { supabase } from '@/lib/supabase';

// Heti családi összefoglaló: a következő hét eseményei, határidői, házi feladatai és gyógyszerei egy helyen.
// Vasárnap a "jövő hetet" mutatja (hétfőtől vasárnapig), a hét többi napján a következő 7 napot.

export type SummaryEvent = {
  id: string;
  title: string;
  startsAt: string;
  location: string | null;
  category: string;
};

export type SummaryDeadline = {
  id: string;
  kind: 'reminder' | 'task' | 'document';
  title: string;
  dueAt: string;
  detail: string | null;
  assignee: string | null;
};

export type SummarySchoolItem = {
  id: string;
  kind: 'homework' | 'exam';
  title: string;
  dueAt: string;
  child: string | null;
};

export type SummaryMedication = {
  id: string;
  name: string;
  dosage: string | null;
  person: string | null;
  schedule: string | null;
  endsOn: string | null;
};

export type WeeklySummary = {
  from: Date;
  to: Date;
  isNextWeek: boolean;
  events: SummaryEvent[];
  deadlines: SummaryDeadline[];
  school: SummarySchoolItem[];
  medications: SummaryMedication[];
  total: number;
};

export function getSummaryRange(now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const isSunday = now.getDay() === 0;
  const from = isSunday ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1) : today;
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7);
  return { from, to, isNextWeek: isSunday };
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function getWeeklySummary(familyId: string, now = new Date()): Promise<WeeklySummary> {
  const { from, to, isNextWeek } = getSummaryRange(now);
  const fromIso = from.toISOString();
  const toIso = to.toISOString();
  const fromDate = fromIso.slice(0, 10);
  const toDate = toIso.slice(0, 10);

  const [events, reminders, tasks, school, documents, medications, members] = await Promise.all([
    supabase
      .from('family_events')
      .select('id, title, starts_at, location_name, category')
      .eq('family_id', familyId)
      .gte('starts_at', fromIso)
      .lt('starts_at', toIso)
      .order('starts_at'),
    supabase
      .from('family_reminders')
      .select('id, title, detail, due_at')
      .eq('family_id', familyId)
      .gte('due_at', fromIso)
      .lt('due_at', toIso)
      .order('due_at'),
    supabase
      .from('family_tasks')
      .select('id, title, detail, due_at, assigned_to_profile_id')
      .eq('family_id', familyId)
      .eq('list_type', 'task')
      .eq('completed', false)
      .gte('due_at', fromIso)
      .lt('due_at', toIso)
      .order('due_at'),
    supabase
      .from('family_school_items')
      .select('id, item_type, title, due_at, child_profile_id')
      .eq('family_id', familyId)
      .in('item_type', ['homework', 'exam'])
      .eq('completed', false)
      .gte('due_at', fromIso)
      .lt('due_at', toIso)
      .order('due_at'),
    supabase
      .from('family_documents')
      .select('id, name, expires_at')
      .eq('family_id', familyId)
      .gte('expires_at', fromIso)
      .lt('expires_at', toIso)
      .order('expires_at'),
    supabase
      .from('medications')
      .select('id, name, dosage_text, frequency, schedule_time, ends_on, person_profile_id, is_active')
      .eq('family_id', familyId)
      .eq('is_active', true)
      .or(`ends_on.is.null,ends_on.gte.${fromDate}`)
      .order('name'),
    supabase.from('family_members').select('profile_id, nickname').eq('family_id', familyId),
  ]);

  for (const result of [events, reminders, tasks, school, documents, medications, members]) fail(result.error);

  const names = new Map<string, string>();
  for (const member of members.data ?? []) {
    const row = member as { profile_id: string; display_name: string | null; nickname: string | null };
    names.set(row.profile_id, row.nickname?.trim() || row.display_name || 'Családtag');
  }

  const deadlines: SummaryDeadline[] = [
    ...(reminders.data ?? []).map((row) => ({
      id: `r-${row.id}`,
      kind: 'reminder' as const,
      title: row.title as string,
      dueAt: row.due_at as string,
      detail: (row.detail as string | null) ?? null,
      assignee: null,
    })),
    ...(tasks.data ?? []).map((row) => ({
      id: `t-${row.id}`,
      kind: 'task' as const,
      title: row.title as string,
      dueAt: row.due_at as string,
      detail: (row.detail as string | null) ?? null,
      assignee: row.assigned_to_profile_id ? (names.get(row.assigned_to_profile_id as string) ?? null) : null,
    })),
    ...(documents.data ?? []).map((row) => ({
      id: `d-${row.id}`,
      kind: 'document' as const,
      title: `${row.name as string} lejár`,
      dueAt: row.expires_at as string,
      detail: null,
      assignee: null,
    })),
  ].sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());

  const medicationItems: SummaryMedication[] = (medications.data ?? [])
    .filter((row) => !row.ends_on || (row.ends_on as string) >= fromDate)
    .map((row) => ({
      id: row.id as string,
      name: row.name as string,
      dosage: (row.dosage_text as string | null) ?? null,
      person: row.person_profile_id ? (names.get(row.person_profile_id as string) ?? null) : null,
      schedule: [row.frequency, row.schedule_time].filter(Boolean).join(' · ') || null,
      endsOn: row.ends_on && (row.ends_on as string) < toDate ? (row.ends_on as string) : null,
    }));

  const eventItems: SummaryEvent[] = (events.data ?? []).map((row) => ({
    id: row.id as string,
    title: row.title as string,
    startsAt: row.starts_at as string,
    location: (row.location_name as string | null) ?? null,
    category: row.category as string,
  }));

  const schoolItems: SummarySchoolItem[] = (school.data ?? []).map((row) => ({
    id: row.id as string,
    kind: row.item_type as 'homework' | 'exam',
    title: row.title as string,
    dueAt: row.due_at as string,
    child: row.child_profile_id ? (names.get(row.child_profile_id as string) ?? null) : null,
  }));

  return {
    from,
    to,
    isNextWeek,
    events: eventItems,
    deadlines,
    school: schoolItems,
    medications: medicationItems,
    total: eventItems.length + deadlines.length + schoolItems.length + medicationItems.length,
  };
}
