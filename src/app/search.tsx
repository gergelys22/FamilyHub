import GlobalSearch from '@/components/global-search';
import { colors, darkColors, spacing } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';
import type { SearchResult } from '@/services/search-type';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function SearchScreen() {
  const { isDark } = useTheme();
  const palette = isDark ? darkColors : colors;
  const router = useRouter();

  function openResult(item: SearchResult) {
    switch (item.entity_type) {
      case 'memories':
        router.push({ pathname: '/memory-details', params: { id: item.entity_id } });
        break;
      case 'events':
        router.push({ pathname: '/event-details', params: { eventId: item.entity_id } });
        break;
      case 'documents':
        router.push('/documents');
        break;
      case 'recipes':
      case 'community_posts':
        router.push('/memories');
        break;
    }
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.background }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Családi keresés</Text>
      </View>
      <GlobalSearch onSelect={openResult} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    minHeight: 60,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  title: { fontSize: 20, fontWeight: '900', textAlign: 'center' },
});
