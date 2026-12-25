import { colors, darkColors, radius, spacing } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';
import type { SearchEntityType } from '@/services/search-type';
import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, Pressable } from 'react-native';

const filters: {
  id: SearchEntityType;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
}[] = [
  { id: 'memories', label: 'Emlékek', icon: 'images-outline', color: '#8B5CF6' },
  { id: 'recipes', label: 'Receptek', icon: 'restaurant-outline', color: '#F59E0B' },
  { id: 'community_posts', label: 'Bejegyzések', icon: 'chatbubble-ellipses-outline', color: '#20BFA7' },
  { id: 'documents', label: 'Dokumentumok', icon: 'document-text-outline', color: '#5685E8' },
  { id: 'events', label: 'Események', icon: 'calendar-outline', color: '#F56C9A' },
];

interface Props {
  selected: SearchEntityType[];
  onChange: (value: SearchEntityType[]) => void;
}

export function SearchFilters({ selected, onChange }: Props) {
  const { isDark } = useTheme();
  const palette = isDark ? darkColors : colors;

  const toggle = (id: SearchEntityType) => {
    onChange(
      selected.includes(id)
        ? selected.filter((item) => item !== id)
        : [...selected, id],
    );
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.filters}
      accessibilityRole="tablist"
    >
      {filters.map((filter) => {
        const active = selected.includes(filter.id);
        return (
          <Pressable
            key={filter.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => toggle(filter.id)}
            style={[
              styles.filter,
              {
                backgroundColor: active ? `${filter.color}18` : palette.surface,
                borderColor: active ? filter.color : palette.border,
              },
            ]}
          >
            <Ionicons name={filter.icon} size={15} color={filter.color} />
            <Text style={[styles.label, { color: active ? filter.color : palette.textSecondary }]}>
              {filter.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  filters: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  filter: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.round,
  },
  label: { fontSize: 12, fontWeight: '800' },
});
