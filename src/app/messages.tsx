import { ConfirmDialog } from '@/components/action-sheet';
import { PresenceDot } from '@/components/presence-dot';
import { colors, darkColors, radius, shadows, spacing } from '@/constants/theme';
import { useChatConversations } from '@/hooks/use-chat';
import { useAuth } from '@/providers/auth-provider';
import { usePresence } from '@/providers/presence-provider';
import { useTheme } from '@/providers/theme-provider';
import { describeChatMessage, findOrCreateDirectConversation, findOrCreateFamilyGroup } from '@/services/chat';
import { getFamilyMembers, getMyFamilies, type FamilyMember } from '@/services/families';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

type Palette = typeof colors | typeof darkColors;

type Conversation = {
  id: string;
  name: string;
  preview: string;
  time: string;
  initial: string;
  tone: string;
  group: boolean;
  memberId: string | null;
  online: boolean;
};

const AVATAR_TONES = ['#2F6BFF', '#E0457B', '#1F9E78', '#D9822B', '#7A4FE0', '#168AA3'];

function toneFor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function formatListTime(value: string) {
  const date = new Date(value);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return date.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Tegnap';
  return date.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' });
}

function Avatar({
  label,
  tone,
  size,
  group,
  online,
  showPresence,
  palette,
}: {
  label: string;
  tone: string;
  size: number;
  group?: boolean;
  online?: boolean;
  showPresence?: boolean;
  palette: Palette;
}) {
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: size / 2,
          backgroundColor: `${tone}26`,
          borderWidth: 2,
          borderColor: `${tone}55`,
        }}
      >
        {group ? (
          <Ionicons name="people" size={size * 0.46} color={tone} />
        ) : (
          <Text style={{ color: tone, fontSize: size * 0.4, fontWeight: '900' }}>{label}</Text>
        )}
      </View>
      {showPresence ? (
        <PresenceDot
          visible={Boolean(online)}
          size={Math.max(12, size * 0.24)}
          style={{ right: -1, bottom: -1, borderWidth: 2, borderColor: palette.background }}
        />
      ) : null}
    </View>
  );
}

export default function MessagesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const palette: Palette = isDark ? darkColors : colors;
  const styles = useMemo(() => createStyles(palette, isDark), [palette, isDark]);
  const { profile } = useAuth();
  const { isProfileOnline } = usePresence();
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [composeVisible, setComposeVisible] = useState(false);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const { conversations: chatConversations, loading, error } = useChatConversations(familyId);
  const [search, setSearch] = useState('');

  function notify(title: string, message: string) {
    setNotice({ title, message });
  }

  useEffect(() => {
    let active = true;
    void getMyFamilies()
      .then(async (families) => {
        const id = families[0]?.id ?? null;
        if (!active) return;
        setFamilyId(id);
        if (!id) return;
        const familyMembers = await getFamilyMembers(id);
        if (active) setMembers(familyMembers);
      })
      .catch((caught: unknown) => {
        if (active) notify('Betöltés sikertelen', caught instanceof Error ? caught.message : 'Próbáld újra később.');
      });
    return () => {
      active = false;
    };
  }, []);

  async function startConversation(target: { type: 'member'; profileId: string } | { type: 'group' }) {
    if (!familyId || !profile?.id || starting) return;
    setStarting(true);
    try {
      const conversationId =
        target.type === 'group'
          ? await findOrCreateFamilyGroup(
              familyId,
              profile.id,
              members.map((member) => member.profile_id),
            )
          : await findOrCreateDirectConversation(familyId, profile.id, target.profileId);
      setComposeVisible(false);
      router.push({ pathname: '/chat-details', params: { conversationId } });
    } catch (caught) {
      notify('Beszélgetés indítása sikertelen', caught instanceof Error ? caught.message : 'Próbáld újra később.');
    } finally {
      setStarting(false);
    }
  }

  const conversations: Conversation[] = chatConversations
    .filter((conversation) => conversation.members.some((member) => member.id === profile?.id))
    .map((conversation) => {
      const firstMember =
        conversation.members.find((member) => member.id !== profile?.id) ?? conversation.members[0];
      const name = conversation.is_group
        ? conversation.title || 'Családi csoport'
        : firstMember?.display_name || 'Beszélgetés';
      const last = conversation.lastMessage as ({ sender_profile_id?: string } & Record<string, unknown>) | null;
      const description = conversation.lastMessage
        ? describeChatMessage(conversation.lastMessage) || 'Még nincs üzenet'
        : 'Még nincs üzenet';
      const mineLast = Boolean(last && last.sender_profile_id && last.sender_profile_id === profile?.id);

      return {
        id: conversation.id,
        name,
        preview: conversation.lastMessage ? `${mineLast ? 'Te: ' : ''}${description}` : description,
        time: conversation.lastMessage ? formatListTime(conversation.lastMessage.created_at) : '',
        initial: (firstMember?.display_name?.charAt(0) || '?').toUpperCase(),
        tone: conversation.is_group ? palette.primary : toneFor(name),
        group: conversation.is_group,
        memberId: conversation.is_group ? null : (firstMember?.id ?? null),
        online: !conversation.is_group && isProfileOnline(firstMember?.id),
      };
    });

  const query = search.trim().toLocaleLowerCase('hu-HU');
  const filteredConversations = query
    ? conversations.filter((conversation) =>
        `${conversation.name} ${conversation.preview}`.toLocaleLowerCase('hu-HU').includes(query),
      )
    : conversations;
  const otherMembers = members.filter((member) => member.profile_id !== profile?.id);
  const onlineCount = otherMembers.filter((member) => isProfileOnline(member.profile_id)).length;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.title}>Üzenetek</Text>
          <Text style={styles.subtitle}>
            {onlineCount > 0 ? `${onlineCount} családtag online` : 'Beszélgetések a családdal'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Üzenetek beállításai"
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <Ionicons name="options-outline" size={22} color={palette.primary} />
        </Pressable>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search" size={20} color={palette.primary} />
        <TextInput
          accessibilityLabel="Üzenetek keresése"
          autoCapitalize="none"
          onChangeText={setSearch}
          placeholder="Keresés a beszélgetésekben…"
          placeholderTextColor={palette.textMuted}
          style={styles.searchInput}
          value={search}
        />
        {search.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Keresés törlése"
            hitSlop={8}
            onPress={() => setSearch('')}
          >
            <Ionicons name="close-circle" size={20} color={palette.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 110 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {!query && otherMembers.length > 0 ? (
          <View style={styles.stripSection}>
            <Text style={styles.sectionLabel}>Családtagok</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Családi csoport megnyitása"
                disabled={starting}
                onPress={() => void startConversation({ type: 'group' })}
                style={({ pressed }) => [styles.stripItem, pressed && styles.pressed]}
              >
                <Avatar label="" tone={palette.primary} size={54} group palette={palette} />
                <Text style={styles.stripName} numberOfLines={1}>
                  Csoport
                </Text>
              </Pressable>
              {otherMembers.map((member) => {
                const label = member.nickname || member.display_name;
                return (
                  <Pressable
                    key={member.profile_id}
                    accessibilityRole="button"
                    accessibilityLabel={`${label} megnyitása`}
                    disabled={starting}
                    onPress={() => void startConversation({ type: 'member', profileId: member.profile_id })}
                    style={({ pressed }) => [styles.stripItem, pressed && styles.pressed]}
                  >
                    <Avatar
                      label={label.charAt(0).toUpperCase()}
                      tone={toneFor(member.display_name)}
                      size={54}
                      showPresence
                      online={isProfileOnline(member.profile_id)}
                      palette={palette}
                    />
                    <Text style={styles.stripName} numberOfLines={1}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {conversations.length > 0 || loading ? <Text style={styles.sectionLabel}>Beszélgetések</Text> : null}

        {loading ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Beszélgetések betöltése…</Text>
          </View>
        ) : error ? (
          <View style={styles.emptyState}>
            <Ionicons name="alert-circle-outline" size={38} color={palette.danger} />
            <Text style={styles.emptyText}>{error.message}</Text>
          </View>
        ) : filteredConversations.length > 0 ? (
          filteredConversations.map((conversation) => (
            <Pressable
              key={conversation.id}
              accessibilityRole="button"
              accessibilityLabel={`${conversation.name} beszélgetés megnyitása`}
              onPress={() =>
                router.push({ pathname: '/chat-details', params: { conversationId: conversation.id } })
              }
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <Avatar
                label={conversation.initial}
                tone={conversation.tone}
                size={58}
                group={conversation.group}
                showPresence={!conversation.group && Boolean(conversation.memberId)}
                online={conversation.online}
                palette={palette}
              />
              <View style={styles.rowContent}>
                <View style={styles.rowTop}>
                  <Text style={styles.name} numberOfLines={1}>
                    {conversation.name}
                  </Text>
                  <Text style={styles.time}>{conversation.time}</Text>
                </View>
                <Text numberOfLines={1} style={styles.preview}>
                  {conversation.preview}
                </Text>
              </View>
            </Pressable>
          ))
        ) : (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons name="chatbubbles-outline" size={34} color={palette.primary} />
            </View>
            <Text style={styles.emptyTitle}>{search ? 'Nincs találat' : 'Még nincs beszélgetés'}</Text>
            <Text style={styles.emptyText}>
              {search
                ? 'Próbálj másik nevet vagy kifejezést keresni.'
                : 'Írj az első üzenetet a családnak a lenti gombbal.'}
            </Text>
          </View>
        )}
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Új üzenet írása"
        onPress={() => setComposeVisible(true)}
        style={({ pressed }) => [styles.composeWrap, { bottom: insets.bottom + spacing.lg }, pressed && styles.pressed]}
      >
        <LinearGradient
          colors={isDark ? ['#2F6BFF', '#1B3FD8'] : ['#3F7BFF', '#1B3FD8']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.composeButton}
        >
          <Ionicons name="create-outline" size={26} color="#FFFFFF" />
        </LinearGradient>
      </Pressable>

      <Modal
        visible={composeVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!starting) setComposeVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            accessibilityLabel="Bezárás"
            style={styles.overlayDismiss}
            onPress={() => {
              if (!starting) setComposeVisible(false);
            }}
          />
          <View style={[styles.modal, { paddingBottom: insets.bottom + spacing.lg }]}>
            <View style={styles.handle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Új üzenet</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bezárás"
                disabled={starting}
                hitSlop={8}
                onPress={() => setComposeVisible(false)}
                style={styles.modalClose}
              >
                <Ionicons name="close" size={20} color={palette.textSecondary} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Pressable
                disabled={starting}
                onPress={() => void startConversation({ type: 'group' })}
                style={({ pressed }) => [styles.pickRow, pressed && styles.pressed]}
              >
                <Avatar label="" tone={palette.primary} size={46} group palette={palette} />
                <View style={styles.flex}>
                  <Text style={styles.pickName}>Családi csoport</Text>
                  <Text style={styles.pickMeta}>Mindenki egy beszélgetésben</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
              </Pressable>
              {otherMembers.map((member) => {
                const label = member.nickname || member.display_name;
                return (
                  <Pressable
                    key={member.profile_id}
                    disabled={starting}
                    onPress={() => void startConversation({ type: 'member', profileId: member.profile_id })}
                    style={({ pressed }) => [styles.pickRow, pressed && styles.pressed]}
                  >
                    <Avatar
                      label={label.charAt(0).toUpperCase()}
                      tone={toneFor(member.display_name)}
                      size={46}
                      palette={palette}
                    />
                    <View style={styles.flex}>
                      <Text style={styles.pickName}>{label}</Text>
                      {isProfileOnline(member.profile_id) ? (
                        <Text style={[styles.pickMeta, { color: palette.success }]}>Online</Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
                  </Pressable>
                );
              })}
              {otherMembers.length === 0 ? (
                <Text style={[styles.emptyText, styles.modalEmpty]}>Még nincs másik családtag, akinek írhatnál.</Text>
              ) : null}
            </ScrollView>
          </View>
          {composeVisible ? (
            <ConfirmDialog
              visible={notice !== null}
              title={notice?.title ?? ''}
              message={notice?.message ?? ''}
              confirmLabel="Rendben"
              destructive={false}
              hideCancel
              onConfirm={() => setNotice(null)}
              onCancel={() => setNotice(null)}
              palette={palette}
            />
          ) : null}
        </View>
      </Modal>

      {!composeVisible ? (
        <ConfirmDialog
          visible={notice !== null}
          title={notice?.title ?? ''}
          message={notice?.message ?? ''}
          confirmLabel="Rendben"
          destructive={false}
          hideCancel
          onConfirm={() => setNotice(null)}
          onCancel={() => setNotice(null)}
          palette={palette}
        />
      ) : null}
    </SafeAreaView>
  );
}

function createStyles(palette: Palette, isDark: boolean) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: palette.background },
    flex: { flex: 1 },
    header: {
      minHeight: 72,
      paddingHorizontal: spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    title: { color: palette.textPrimary, fontSize: 31, fontWeight: '900', letterSpacing: -0.8 },
    subtitle: { marginTop: 2, color: palette.textSecondary, fontSize: 13, fontWeight: '700' },
    headerButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.round,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      ...shadows.card,
    },
    searchBox: {
      minHeight: 52,
      marginHorizontal: spacing.lg,
      paddingHorizontal: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      borderRadius: radius.round,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
    },
    searchInput: { flex: 1, color: palette.textPrimary, fontSize: 15, fontWeight: '600' },
    content: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.sm },
    sectionLabel: {
      marginBottom: 2,
      color: palette.textMuted,
      fontSize: 11,
      fontWeight: '900',
      letterSpacing: 1,
      textTransform: 'uppercase',
    },
    stripSection: { marginBottom: spacing.sm, gap: spacing.sm },
    strip: { gap: spacing.lg, paddingRight: spacing.lg },
    stripItem: { width: 62, alignItems: 'center', gap: 6 },
    stripName: { color: palette.textSecondary, fontSize: 11, fontWeight: '800', textAlign: 'center' },
    row: {
      minHeight: 84,
      padding: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      ...shadows.card,
    },
    rowContent: { flex: 1, gap: 5 },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    name: { flex: 1, color: palette.textPrimary, fontSize: 16, fontWeight: '900' },
    time: { color: palette.textMuted, fontSize: 11, fontWeight: '800' },
    preview: { color: palette.textSecondary, fontSize: 14, fontWeight: '600' },
    emptyState: { alignItems: 'center', paddingTop: 56, paddingHorizontal: spacing.xl, gap: spacing.sm },
    emptyIcon: {
      width: 72,
      height: 72,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 36,
      backgroundColor: palette.primarySoft,
    },
    emptyTitle: { color: palette.textPrimary, fontSize: 18, fontWeight: '900' },
    emptyText: { color: palette.textMuted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
    composeWrap: { position: 'absolute', right: spacing.lg, ...shadows.floating },
    composeButton: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center', borderRadius: 30 },
    pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
    modalOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: isDark ? 'rgba(3, 10, 24, 0.78)' : 'rgba(23, 43, 77, 0.4)',
    },
    overlayDismiss: { flex: 1 },
    modal: {
      maxHeight: '78%',
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.sm,
      gap: spacing.sm,
      borderTopWidth: 1,
      borderColor: palette.border,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      backgroundColor: palette.surface,
    },
    handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: palette.borderStrong },
    modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.xs },
    modalTitle: { color: palette.textPrimary, fontSize: 21, fontWeight: '900' },
    modalClose: {
      width: 34,
      height: 34,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 17,
      backgroundColor: palette.surfaceElevated,
    },
    modalEmpty: { paddingVertical: spacing.lg },
    pickRow: {
      minHeight: 66,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: palette.border,
    },
    pickName: { color: palette.textPrimary, fontSize: 15, fontWeight: '800' },
    pickMeta: { marginTop: 2, color: palette.textMuted, fontSize: 11, fontWeight: '700' },
  });
}