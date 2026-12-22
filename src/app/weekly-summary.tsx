import { ScreenCloseButton } from '@/components/screen-close-button';
import { colors, darkColors, radius, shadows, spacing } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';
import { getMyFamilies } from '@/services/families';
import { getWeeklySummary, type WeeklySummary } from '@/services/weekly-summary';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function formatDay(value: string) {
  return new Date(value).toLocaleDateString('hu-HU', { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
}

function formatRange(from: Date, to: Date) {
  const last = new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1);
  const fmt = (date: Date) => date.toLocaleDateString('hu-HU', { month: 'long', day: 'numeric' });
  return `${fmt(from)} – ${fmt(last)}`;
}

type Palette = typeof colors | typeof darkColors;

function Section({
palette,
title,
icon,
color,
count,
children,
}: {
palette: Palette;
title: string;
icon: IconName;
color: string;
count: number;
children: React.ReactNode;
}) {
  return (
    <View style={[styles.section, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <View style={styles.sectionHeader}>
        <View style={[styles.sectionIcon, { backgroundColor: `${color}22` }]}>
          <Ionicons name={icon} size={20} color={color} />
        </View>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>{title}</Text>
        <View style={[styles.countBadge, { backgroundColor: `${color}22` }]}>
          <Text style={[styles.countText, { color }]}>{count}</Text>
        </View>
      </View>
      {count === 0 ? (
        <Text style={[styles.emptyLine, { color: palette.textMuted }]}>Nincs ilyen tétel ezen a héten.</Text>
      ) : (
        children
      )}
    </View>
  );
}

function Row({
palette,
when,
title,
meta,
}: {
palette: Palette;
when: string;
title: string;
meta?: string | null;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowWhen, { color: palette.textSecondary }]}>{when}</Text>
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, { color: palette.textPrimary }]} numberOfLines={2}>
          {title}
        </Text>
        {meta ? (
          <Text style={[styles.rowMeta, { color: palette.textMuted }]} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
    </View>
  );
}


export default function WeeklySummaryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const palette = isDark ? darkColors : colors;

  const [summary, setSummary] = useState<WeeklySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(async () => {
    const families = await getMyFamilies();
    const id = families[0]?.id;
    if (!id) throw new Error('Nincs kiválasztott családi kör.');
    return getWeeklySummary(id);
  }, []);

  useEffect(() => {
    let active = true;
    fetchSummary()
      .then((result) => {
        if (active) setSummary(result);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : 'Az összefoglaló betöltése sikertelen.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchSummary]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top']}>
      <View style={styles.header}>
        <ScreenCloseButton />
        <Text style={[styles.title, { color: palette.textPrimary }]}>Heti összefoglaló</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Frissítés"
          onPress={() => {
            setLoading(true);
            setError(null);
            fetchSummary()
              .then(setSummary)
              .catch((caught: unknown) =>
                setError(caught instanceof Error ? caught.message : 'Az összefoglaló betöltése sikertelen.'),
              )
              .finally(() => setLoading(false));
          }}
          style={[styles.refresh, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Ionicons name="refresh-outline" size={20} color={palette.primary} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        {loading ? <ActivityIndicator color={palette.primary} size="large" style={styles.loader} /> : null}

        {error ? (
          <View style={[styles.errorCard, { backgroundColor: isDark ? '#3B1622' : '#FFF1F3' }]}>
            <Ionicons name="alert-circle" size={20} color={palette.danger} />
            <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
          </View>
        ) : null}

        {summary && !loading ? (
          <>
            <LinearGradient
              colors={isDark ? ['#1B4FC4', '#12307A'] : ['#2F6BFF', '#1B3FD8']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.hero}
            >
              <Text style={styles.heroKicker}>{summary.isNextWeek ? 'JÖVŐ HÉT' : 'KÖVETKEZŐ 7 NAP'}</Text>
              <Text style={styles.heroTitle}>{formatRange(summary.from, summary.to)}</Text>
              <View style={styles.heroStats}>
                {[
                  [summary.events.length, 'esemény'],
                  [summary.deadlines.length, 'határidő'],
                  [summary.school.length, 'iskolai'],
                  [summary.medications.length, 'gyógyszer'],
                ].map(([value, label]) => (
                  <View key={label as string} style={styles.heroStat}>
                    <Text style={styles.heroStatValue}>{value}</Text>
                    <Text style={styles.heroStatLabel}>{label}</Text>
                  </View>
                ))}
              </View>
            </LinearGradient>

            <Section palette={palette} title="Események" icon="calendar" color="#8B5CF6" count={summary.events.length}>
              {summary.events.map((event) => (
                <Row
                  palette={palette}
                  key={event.id}
                  when={`${formatDay(event.startsAt)}\n${formatTime(event.startsAt)}`}
                  title={event.title}
                  meta={event.location}
                />
              ))}
            </Section>

            <Section palette={palette} title="Határidők" icon="alarm" color="#F59E0B" count={summary.deadlines.length}>
              {summary.deadlines.map((item) => (
                <Row
                  palette={palette}
                  key={item.id}
                  when={`${formatDay(item.dueAt)}\n${formatTime(item.dueAt)}`}
                  title={item.title}
                  meta={
                    [
                      item.kind === 'reminder' ? 'Emlékeztető' : item.kind === 'task' ? 'Teendő' : 'Dokumentum',
                      item.assignee,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  }
                />
              ))}
            </Section>

            <Section palette={palette} title="Házi feladatok és dolgozatok" icon="school" color="#38BDF8" count={summary.school.length}>
              {summary.school.map((item) => (
                <Row
                  palette={palette}
                  key={item.id}
                  when={`${formatDay(item.dueAt)}\n${formatTime(item.dueAt)}`}
                  title={item.title}
                  meta={[item.kind === 'exam' ? 'Dolgozat' : 'Házi feladat', item.child].filter(Boolean).join(' · ')}
                />
              ))}
            </Section>

            <Section palette={palette} title="Gyógyszerek" icon="medkit" color="#F55B91" count={summary.medications.length}>
              {summary.medications.map((item) => (
                <Row
                  palette={palette}
                  key={item.id}
                  when={item.person ?? 'Család'}
                  title={`${item.name}${item.dosage ? ` · ${item.dosage}` : ''}`}
                  meta={
                    [item.schedule, item.endsOn ? `utolsó nap: ${formatDay(item.endsOn)}` : null]
                      .filter(Boolean)
                      .join(' · ') || null
                  }
                />
              ))}
            </Section>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/calendar')}
              style={({ pressed }) => [styles.link, { borderColor: palette.border }, pressed && styles.pressed]}
            >
              <Ionicons name="calendar-outline" size={18} color={palette.primary} />
              <Text style={[styles.linkText, { color: palette.primary }]}>Megnyitás a naptárban</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    minHeight: 64,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: { flex: 1, fontSize: 22, fontWeight: '900', letterSpacing: -0.4, textAlign: 'center' },
  refresh: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.round,
    borderWidth: StyleSheet.hairlineWidth,
  },
  content: { paddingHorizontal: spacing.lg, gap: spacing.md },
  loader: { paddingVertical: 60 },
  errorCard: { padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.md },
  errorText: { flex: 1, fontSize: 13 },
  hero: { padding: spacing.lg, gap: spacing.sm, borderRadius: radius.xl, ...shadows.floating },
  heroKicker: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  heroTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  heroStats: { marginTop: spacing.sm, flexDirection: 'row', gap: spacing.sm },
  heroStat: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  heroStatValue: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
  heroStatLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 10, fontWeight: '800' },
  section: { padding: spacing.md, gap: spacing.sm, borderRadius: radius.lg, borderWidth: 1, ...shadows.card },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  sectionTitle: { flex: 1, fontSize: 16, fontWeight: '900' },
  countBadge: { minWidth: 26, height: 26, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  countText: { fontSize: 12, fontWeight: '900' },
  emptyLine: { fontSize: 12, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: 6 },
  rowWhen: { width: 78, fontSize: 11, fontWeight: '800', lineHeight: 15, textTransform: 'capitalize' },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: '800' },
  rowMeta: { fontSize: 11, fontWeight: '600' },
  link: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  linkText: { fontSize: 14, fontWeight: '900' },
  pressed: { opacity: 0.75 },
});
