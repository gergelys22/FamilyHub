import { colors, darkColors, radius, spacing } from '@/constants/theme';
import { useTheme } from '@/providers/theme-provider';
import type { SearchEntityType, SearchResult } from '@/services/search-type';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const config: Record<
  SearchEntityType,
  { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; color: string }
> = {
  memories: { icon: 'images-outline', label: 'Emlék', color: '#8B5CF6' },
  recipes: { icon: 'restaurant-outline', label: 'Recept', color: '#F59E0B' },
  community_posts: { icon: 'chatbubble-ellipses-outline', label: 'Bejegyzés', color: '#20BFA7' },
  documents: { icon: 'document-text-outline', label: 'Dokumentum', color: '#5685E8' },
  events: { icon: 'calendar-outline', label: 'Esemény', color: '#F56C9A' },
};

interface Props {
  item: SearchResult;
  onSelect: (item: SearchResult) => void;
}

export function SearchResultItem({ item, onSelect }: Props) {
  const { isDark } = useTheme();
  const palette = isDark ? darkColors : colors;
  const type = config[item.entity_type];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${type.label}: ${item.title}`}
      onPress={() => onSelect(item)}
      style={({ pressed }) => [
        styles.result,
        { backgroundColor: palette.surface, borderColor: palette.border },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.icon, { backgroundColor: `${type.color}18` }]}>
        <Ionicons name={type.icon} size={20} color={type.color} />
      </View>
      <View style={styles.body}>
        <Text numberOfLines={1} style={[styles.title, { color: palette.textPrimary }]}>
          {item.title || type.label}
        </Text>
        {item.content ? (
          <Text numberOfLines={2} style={[styles.content, { color: palette.textSecondary }]}>
            {item.content}
          </Text>
        ) : null}
        <Text style={[styles.type, { color: type.color }]}>{type.label}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  result: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  icon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  body: { flex: 1, gap: 3 },
  title: { fontSize: 14, fontWeight: '900' },
  content: { fontSize: 12, lineHeight: 17 },
  type: { fontSize: 10, fontWeight: '900', textTransform: 'uppercase' },
  pressed: { opacity: 0.75 },
});
