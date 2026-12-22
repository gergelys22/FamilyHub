import { colors, darkColors, radius, shadows, spacing } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';
import { getMyFamilies } from '@/services/families';
import { getWeeklySummary, type WeeklySummary } from '@/services/weekly-summary';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/**
 * Főoldali kártya a heti összefoglalóról.
 * Alapból vasárnap 16 órától hétfő délig látszik; az `always` tulajdonsággal bármikor megjeleníthető.
 */
export function WeeklySummaryCard({ always = false }: { always?: boolean }) {
  const router = useRouter();
  const { isDark } = useTheme();
  const palette = isDark ? darkColors : colors;
  const [summary, setSummary] = useState<WeeklySummary | null>(null);

  const now = new Date();
  const visibleWindow =
    (now.getDay() === 0 && now.getHours() >= 16) || (now.getDay() === 1 && now.getHours() < 12);
  const show = always || visibleWindow;

  useEffect(() => {
    if (!show) return;
    let active = true;
    void getMyFamilies()
      .then((families) => (families[0] ? getWeeklySummary(families[0].id) : null))
      .then((result) => {
        if (active) setSummary(result);
      })
      .catch(() => {
        // A kártya hiba esetén egyszerűen nem jelenik meg.
      });
    return () => {
      active = false;
    };
  }, [show]);

  if (!show || !summary || summary.total === 0) return null;

  const parts = [
    summary.events.length ? `${summary.events.length} esemény` : null,
    summary.deadlines.length ? `${summary.deadlines.length} határidő` : null,
    summary.school.length ? `${summary.school.length} iskolai feladat` : null,
    summary.medications.length ? `${summary.medications.length} gyógyszer` : null,
  ].filter(Boolean);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Heti családi összefoglaló megnyitása"
      onPress={() => router.push('/weekly-summary' as never)}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <LinearGradient
        colors={isDark ? ['#1B4FC4', '#12307A'] : ['#2F6BFF', '#1B3FD8']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.card}
      >
        <View style={styles.icon}>
          <Ionicons name="sparkles" size={22} color="#FFFFFF" />
        </View>
        <View style={styles.text}>
          <Text style={styles.title}>{summary.isNextWeek ? 'Jövő heti összefoglaló' : 'Heti összefoglaló'}</Text>
          <Text style={styles.sub} numberOfLines={2}>
            {parts.join(' · ')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="rgba(255,255,255,0.85)" />
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.xl,
    ...shadows.floating,
  },
  icon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  text: { flex: 1, gap: 2 },
  title: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '700' },
  pressed: { opacity: 0.85 },
});
