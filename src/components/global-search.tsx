import { colors, darkColors, radius, spacing } from '@/constants/theme';
import { useGlobalSearch } from '@/hooks/use-global-search';
import { useTheme } from '@/providers/theme-provider';
import type { SearchEntityType, SearchResult } from '@/services/search-type';
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { SearchFilters } from './search-filter';
import { SearchResultItem } from './search-result-item';

interface Props {
  onSelect: (item: SearchResult) => void;
}

const ALL_TYPES: SearchEntityType[] = [
  'memories',
  'recipes',
  'community_posts',
  'documents',
  'events',
];

const labels: Record<SearchEntityType, string> = {
  memories: 'Emlékek',
  recipes: 'Receptek',
  community_posts: 'Bejegyzések',
  documents: 'Dokumentumok',
  events: 'Események',
};

export default function GlobalSearch({ onSelect }: Props) {
  const { isDark } = useTheme();
  const palette = isDark ? darkColors : colors;
  const [query, setQuery] = useState('');
  const [selectedTypes, setSelectedTypes] = useState<SearchEntityType[]>(ALL_TYPES);

  const { results, loading, error } = useGlobalSearch(query, selectedTypes, {
    debounceMs: 300,
    limit: 50,
  });

  const groupedResults = useMemo(
    () =>
      results.reduce<Partial<Record<SearchEntityType, SearchResult[]>>>((groups, result) => {
        (groups[result.entity_type] ??= []).push(result);
        return groups;
      }, {}),
    [results],
  );
  const queryIsLongEnough = query.trim().length >= 2;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={[styles.inputWrapper, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Ionicons name="search" size={20} color={palette.primary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Keress emlékek, receptek, bejegyzések között..."
            placeholderTextColor={palette.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Keresés a családi tartalmak között"
            style={[styles.input, { color: palette.textPrimary }]}
          />
          {query.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Keresés törlése"
              hitSlop={8}
              onPress={() => setQuery('')}
            >
              <Ionicons name="close-circle" size={20} color={palette.textMuted} />
            </Pressable>
          ) : null}
        </View>
        <SearchFilters selected={selectedTypes} onChange={setSelectedTypes} />
      </View>

      <ScrollView
        style={styles.results}
        contentContainerStyle={styles.resultsContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!queryIsLongEnough ? (
          <View style={styles.message}>
            <Ionicons name="search-outline" size={28} color={palette.textMuted} />
            <Text style={[styles.messageText, { color: palette.textSecondary }]}>
              Kezdj el gépelni – legalább 2 karakter szükséges a kereséshez.
            </Text>
          </View>
        ) : selectedTypes.length === 0 ? (
          <View style={styles.message}>
            <Text style={[styles.messageText, { color: palette.textSecondary }]}>
              Válassz legalább egy tartalomtípust a szűrők közül.
            </Text>
          </View>
        ) : loading ? (
          <View style={styles.message}>
            <ActivityIndicator color={palette.primary} />
            <Text style={[styles.messageText, { color: palette.textSecondary }]}>Keresés folyamatban...</Text>
          </View>
        ) : error ? (
          <View style={[styles.error, { backgroundColor: isDark ? '#3B1622' : '#FFF1F3' }]}>
            <Ionicons name="alert-circle-outline" size={19} color={palette.danger} />
            <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
          </View>
        ) : results.length === 0 ? (
          <View style={styles.message}>
            <Ionicons name="file-tray-outline" size={28} color={palette.textMuted} />
            <Text style={[styles.messageText, { color: palette.textSecondary }]}>
              Nem találtunk egyező tartalmat.
            </Text>
          </View>
        ) : (
          <>
            <Text style={[styles.summary, { color: palette.textSecondary }]}>
              {results.length} találat a családi tartalmak között
            </Text>
            {ALL_TYPES.filter((type) => groupedResults[type]?.length).map((type) => (
              <View key={type} style={styles.group}>
                <Text style={[styles.groupTitle, { color: palette.textPrimary }]}>
                  {labels[type]} ({groupedResults[type]?.length})
                </Text>
                {groupedResults[type]?.map((item) => (
                  <SearchResultItem key={`${item.entity_type}:${item.entity_id}`} item={item} onSelect={onSelect} />
                ))}
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { gap: spacing.sm },
  inputWrapper: {
    minHeight: 52,
    marginHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  input: { flex: 1, minHeight: 48, fontSize: 14 },
  results: { flex: 1 },
  resultsContent: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md },
  message: { minHeight: 150, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  messageText: { maxWidth: 300, textAlign: 'center', fontSize: 13, lineHeight: 19 },
  error: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
  errorText: { flex: 1, fontSize: 13 },
  summary: { fontSize: 12, fontWeight: '700' },
  group: { gap: spacing.sm },
  groupTitle: { fontSize: 15, fontWeight: '900' },
});
