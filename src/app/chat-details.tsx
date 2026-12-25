import { ActionSheet, ConfirmDialog, type SheetAction } from '@/components/action-sheet';
import { ChatAttachmentView } from '@/components/chat-attachment';
import { PresenceDot } from '@/components/presence-dot';
import { ScreenCloseButton } from '@/components/screen-close-button';
import { colors, darkColors, radius, shadows, spacing } from '@/constants/theme';
import { useChatMessages } from '@/hooks/use-chat';
import { useAuth } from '@/providers/auth-provider';
import { useCall } from '@/providers/call-provider';
import { usePresence } from '@/providers/presence-provider';
import { useTheme } from '@/providers/theme-provider';
import {
  CHAT_ATTACHMENT_MAX_BYTES,
  getChatConversation,
  kindFromMimeType,
  type ChatAttachmentInput,
  type ChatConversation,
  type ChatMessage,
} from '@/services/chat';
import { Ionicons } from '@expo/vector-icons';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

type Palette = typeof colors | typeof darkColors;

const AVATAR_TONES = ['#2F6BFF', '#E0457B', '#1F9E78', '#D9822B', '#7A4FE0', '#168AA3'];
const CLUSTER_GAP_MS = 5 * 60 * 1000;

function toneFor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function formatElapsed(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function messageOf(caught: unknown, fallback: string) {
  return caught instanceof Error ? caught.message : fallback;
}

function dayLabel(value: string) {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return 'Ma';
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Tegnap';
  return date.toLocaleDateString('hu-HU', { weekday: 'long', month: 'long', day: 'numeric' });
}

function SmallAvatar({ name, size, palette }: { name: string; size: number; palette: Palette }) {
  const tone = toneFor(name);
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: size / 2,
        backgroundColor: `${tone}26`,
        borderWidth: 1.5,
        borderColor: `${tone}55`,
      }}
    >
      <Text style={{ color: tone, fontSize: size * 0.42, fontWeight: '900' }}>
        {(name.charAt(0) || '?').toUpperCase()}
      </Text>
    </View>
  );
}

export default function ChatDetailsScreen() {
  const router = useRouter();
  const { isDark } = useTheme();
  const palette: Palette = isDark ? darkColors : colors;
  const styles = useMemo(() => createStyles(palette, isDark), [palette, isDark]);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { profile } = useAuth();
  const { placeCall } = useCall();
  const { isProfileOnline } = usePresence();
  const { conversationId } = useLocalSearchParams<{ conversationId?: string }>();
  const scrollRef = useRef<ScrollView>(null);
  const [conversation, setConversation] = useState<ChatConversation | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [attachMenuVisible, setAttachMenuVisible] = useState(false);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChatMessage | null>(null);
  const [viewerImage, setViewerImage] = useState<{ uri: string; name: string } | null>(null);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const { messages, loading, error, send, sendAttachment, edit, remove } = useChatMessages(
    conversationId ?? null,
    profile?.id ?? null,
  );
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);
  const recording = recorderState.isRecording;

  function notify(title: string, message: string) {
    setNotice({ title, message });
  }

  useEffect(() => {
    if (!conversationId) return;
    void getChatConversation(conversationId)
      .then(setConversation)
      .catch(() => setConversation(null));
  }, [conversationId]);

  const isGroup = conversation?.is_group ?? false;
  const other = conversation?.members.find((member) => member.id !== profile?.id);
  const title = isGroup ? conversation?.title || 'Családi csoport' : other?.display_name || 'Beszélgetés';
  const otherOnline = !isGroup && isProfileOnline(other?.id);
  const subtitle = isGroup
    ? `${conversation?.members.length ?? 0} résztvevő`
    : otherOnline
      ? 'Online'
      : 'Családtag';

  async function handleSend() {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      if (editing) {
        if (text !== editing.body) await edit(editing.id, text);
        setEditing(null);
      } else {
        await send(text);
      }
      setDraft('');
    } catch (caught) {
      notify(editing ? 'Módosítás sikertelen' : 'Küldés sikertelen', messageOf(caught, 'Próbáld újra.'));
    } finally {
      setSending(false);
    }
  }

  async function uploadFile(file: ChatAttachmentInput) {
    if (file.size && file.size > CHAT_ATTACHMENT_MAX_BYTES) {
      notify('Túl nagy fájl', 'A csatolmány mérete legfeljebb 25 MB lehet.');
      return;
    }
    setSending(true);
    try {
      await sendAttachment(file);
    } catch (caught) {
      notify('Küldés sikertelen', messageOf(caught, 'Próbáld újra.'));
    } finally {
      setSending(false);
    }
  }

  async function handleMediaResult(result: ImagePicker.ImagePickerResult) {
    if (result.canceled) return;
    const asset = result.assets[0];
    const isVideo = asset.type === 'video';
    await uploadFile({
      uri: asset.uri,
      name: asset.fileName ?? `${isVideo ? 'video' : 'foto'}-${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`,
      mimeType: asset.mimeType ?? (isVideo ? 'video/mp4' : 'image/jpeg'),
      size: asset.fileSize,
      kind: isVideo ? 'video' : 'image',
    });
  }

  async function pickFromLibrary() {
    setAttachMenuVisible(false);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        quality: 0.8,
      });
      await handleMediaResult(result);
    } catch (caught) {
      notify('Kiválasztás sikertelen', messageOf(caught, 'Próbáld újra.'));
    }
  }

  async function takePhoto() {
    setAttachMenuVisible(false);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        notify('Nincs kamera-engedély', 'Engedélyezd a kamerát a telefon beállításaiban.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images', 'videos'],
        quality: 0.8,
      });
      await handleMediaResult(result);
    } catch (caught) {
      notify('Kamera sikertelen', messageOf(caught, 'Próbáld újra.'));
    }
  }

  async function pickDocument() {
    setAttachMenuVisible(false);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (result.canceled) return;
      const file = result.assets[0];
      await uploadFile({
        uri: file.uri,
        name: file.name,
        mimeType: file.mimeType,
        size: file.size,
        kind: kindFromMimeType(file.mimeType),
      });
    } catch (caught) {
      notify('Kiválasztás sikertelen', messageOf(caught, 'Próbáld újra.'));
    }
  }

  async function startRecording() {
    if (sending) return;
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        notify('Nincs mikrofon-engedély', 'Engedélyezd a mikrofont a telefon beállításaiban.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (caught) {
      notify('Felvétel sikertelen', messageOf(caught, 'Próbáld újra.'));
    }
  }

  async function finishRecording(shouldSend: boolean) {
    const durationMs = recorderState.durationMillis;
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
    } catch (caught) {
      notify('Felvétel sikertelen', messageOf(caught, 'Próbáld újra.'));
      return;
    }
    const uri = recorder.uri;
    if (!shouldSend || !uri) return;
    await uploadFile({
      uri,
      name: 'hanguzenet.m4a',
      mimeType: 'audio/mp4',
      kind: 'audio',
      durationMs,
    });
  }

  const hasDraft = draft.trim().length > 0;

  function startEdit(message: ChatMessage) {
    setEditing(message);
    setDraft(message.body);
  }

  function cancelEdit() {
    setEditing(null);
    setDraft('');
  }

  function performDelete(message: ChatMessage) {
    if (editing?.id === message.id) cancelEdit();
    void remove(message).catch((caught) => notify('Törlés sikertelen', messageOf(caught, 'Próbáld újra.')));
  }

  // Csak a saját üzenetekhez: szerkesztés (ha van szövege) és törlés.
  function openMessageActions(message: ChatMessage) {
    setActionMessage(message);
  }

  const messageActions: SheetAction[] = actionMessage
    ? [
        ...(actionMessage.body.length > 0
          ? [{ key: 'edit', label: 'Szerkesztés', icon: 'pencil-outline' as const, onPress: () => startEdit(actionMessage) }]
          : []),
        {
          key: 'delete',
          label: 'Törlés mindenkinek',
          icon: 'trash-outline' as const,
          destructive: true,
          // iOS-en egy másik Modal csak az előző eltűnése után nyitható
          onPress: () => setTimeout(() => setDeleteTarget(actionMessage), 250),
        },
      ]
    : [];

  const openProfile = () =>
    router.push({
      pathname: '/family-member-profile',
      params: { memberId: isGroup ? 'family' : other?.id },
    });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <View style={styles.header}>
          <ScreenCloseButton />
          <Pressable accessibilityRole="button" accessibilityLabel="Profil megnyitása" onPress={openProfile} style={styles.identity}>
            <View>
              <View style={[styles.headerAvatar, { backgroundColor: `${isGroup ? palette.primary : toneFor(title)}26` }]}>
                {isGroup ? (
                  <Ionicons name="people" size={22} color={palette.primary} />
                ) : (
                  <Text style={[styles.headerInitial, { color: toneFor(title) }]}>
                    {(title.charAt(0) || '?').toUpperCase()}
                  </Text>
                )}
              </View>
              {!isGroup && other?.id ? (
                <PresenceDot
                  visible={otherOnline}
                  size={12}
                  style={{ right: -1, bottom: -1, borderWidth: 2, borderColor: palette.surface }}
                />
              ) : null}
            </View>
            <View style={styles.identityText}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {title}
              </Text>
              <Text style={[styles.headerSubtitle, otherOnline && { color: palette.success }]} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hanghívás indítása"
            disabled={!conversationId}
            onPress={() => conversationId && void placeCall({ conversationId, type: 'audio', name: title })}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Ionicons name="call-outline" size={20} color={palette.primary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Videóhívás indítása"
            disabled={!conversationId}
            onPress={() => conversationId && void placeCall({ conversationId, type: 'video', name: title })}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Ionicons name="videocam-outline" size={22} color={palette.primary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Részletek"
            onPress={openProfile}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Ionicons name="information-circle-outline" size={22} color={palette.primary} />
          </Pressable>
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.messages}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        >
          <View style={styles.encryption}>
            <Ionicons name="lock-closed-outline" size={13} color={palette.textMuted} />
            <Text style={styles.encryptionText}>Csak a beszélgetés résztvevői férnek hozzá</Text>
          </View>
          {loading ? <Text style={styles.status}>Üzenetek betöltése…</Text> : null}
          {error ? <Text style={styles.error}>{error.message}</Text> : null}
          {!loading && !error && messages.length === 0 ? (
            <View style={styles.emptyChat}>
              <View style={styles.emptyChatIcon}>
                <Ionicons name="chatbubble-ellipses-outline" size={32} color={palette.primary} />
              </View>
              <Text style={styles.status}>Még nincs üzenet. Írj egyet elsőként!</Text>
            </View>
          ) : null}

          {messages.map((message, index) => {
            const mine = message.sender_profile_id === profile?.id;
            const hasBody = message.body.length > 0;
            if (!hasBody && message.attachments.length === 0) return null;

            const previous = messages[index - 1];
            const next = messages[index + 1];
            const created = new Date(message.created_at);
            const showDay = !previous || new Date(previous.created_at).toDateString() !== created.toDateString();
            const sameAsPrevious =
              !!previous &&
              !showDay &&
              previous.sender_profile_id === message.sender_profile_id &&
              created.getTime() - new Date(previous.created_at).getTime() < CLUSTER_GAP_MS;
            const sameAsNext =
              !!next &&
              next.sender_profile_id === message.sender_profile_id &&
              new Date(next.created_at).toDateString() === created.toDateString() &&
              new Date(next.created_at).getTime() - created.getTime() < CLUSTER_GAP_MS;
            const firstInCluster = !sameAsPrevious;
            const lastInCluster = !sameAsNext;
            const authorName = message.sender.display_name;

            return (
              <View key={message.id}>
                {showDay ? (
                  <View style={styles.dayRow}>
                    <View style={styles.dayLine} />
                    <Text style={styles.dayText}>{dayLabel(message.created_at)}</Text>
                    <View style={styles.dayLine} />
                  </View>
                ) : null}

                <View
                  style={[
                    styles.messageRow,
                    mine && styles.messageRowMine,
                    { marginTop: firstInCluster ? spacing.sm : 2 },
                  ]}
                >
                  {isGroup && !mine ? (
                    <View style={styles.avatarSlot}>
                      {lastInCluster ? <SmallAvatar name={authorName} size={30} palette={palette} /> : null}
                    </View>
                  ) : null}

                  <View style={[styles.messageBlock, mine && styles.mineBlock]}>
                    {isGroup && !mine && firstInCluster ? (
                      <Text style={[styles.author, { color: toneFor(authorName) }]}>{authorName}</Text>
                    ) : null}

                    {message.attachments.map((attachment) => (
                      <ChatAttachmentView
                        key={attachment.id}
                        attachment={attachment}
                        mine={mine}
                        palette={palette}
                        onImagePress={(image, uri) => setViewerImage({ uri, name: image.file_name })}
                      />
                    ))}

                    {hasBody ? (
                      <Pressable
                        accessibilityHint={mine ? 'Tartsd nyomva a szerkesztéshez vagy törléshez' : undefined}
                        delayLongPress={350}
                        disabled={!mine}
                        onLongPress={() => openMessageActions(message)}
                        style={[
                          styles.bubble,
                          mine ? styles.myBubble : styles.theirBubble,
                          mine && lastInCluster && styles.myBubbleTail,
                          !mine && lastInCluster && styles.theirBubbleTail,
                          editing?.id === message.id && styles.editingBubble,
                        ]}
                      >
                        <Text style={[styles.messageText, { color: mine ? '#FFFFFF' : palette.textPrimary }]}>
                          {message.body}
                        </Text>
                      </Pressable>
                    ) : null}

                    {lastInCluster ? (
                      <View style={styles.timeRow}>
                        <Text style={styles.time}>
                          {created.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' })}
                          {message.edited_at ? ' · szerkesztve' : ''}
                        </Text>
                        {mine ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Üzenet műveletei"
                            hitSlop={10}
                            onPress={() => openMessageActions(message)}
                          >
                            <Ionicons name="ellipsis-horizontal" size={16} color={palette.textMuted} />
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}

          {isGroup && conversation ? (
            <View style={styles.participantsCard}>
              <Text style={styles.participantsTitle}>A csoport résztvevői</Text>
              {conversation.members.map((member) => (
                <Pressable
                  key={member.id}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({ pathname: '/family-member-profile', params: { memberId: member.id } })
                  }
                  style={({ pressed }) => [styles.participant, pressed && styles.pressed]}
                >
                  <SmallAvatar name={member.display_name} size={38} palette={palette} />
                  <Text style={styles.participantName}>{member.display_name}</Text>
                  {isProfileOnline(member.id) ? <View style={styles.onlineBadge} /> : null}
                  <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </ScrollView>

        {recording ? (
          <View style={styles.composerWrap}>
            <View style={styles.composer}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Felvétel elvetése"
                onPress={() => void finishRecording(false)}
                style={styles.iconButton}
              >
                <Ionicons name="trash-outline" size={24} color={palette.danger} />
              </Pressable>
              <View style={styles.recordingInfo}>
                <View style={[styles.recordingDot, { backgroundColor: palette.danger }]} />
                <Text style={styles.recordingTime}>{formatElapsed(recorderState.durationMillis)}</Text>
                <Text style={styles.recordingLabel}>Felvétel…</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hangüzenet küldése"
                onPress={() => void finishRecording(true)}
                style={styles.send}
              >
                <Ionicons name="send" size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.composerWrap}>
            {editing ? (
              <View style={styles.editBanner}>
                <View style={styles.editBar} />
                <View style={styles.editBannerText}>
                  <Text style={styles.editTitle}>Üzenet szerkesztése</Text>
                  <Text style={styles.editPreview} numberOfLines={1}>
                    {editing.body}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Szerkesztés elvetése"
                  hitSlop={10}
                  onPress={cancelEdit}
                >
                  <Ionicons name="close" size={20} color={palette.textMuted} />
                </Pressable>
              </View>
            ) : null}
            <View style={styles.composer}>
              {editing ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Csatolmány hozzáadása"
                  disabled={sending}
                  onPress={() => setAttachMenuVisible(true)}
                  style={[styles.iconButton, sending && styles.disabled]}
                >
                  <Ionicons name="add-circle" size={30} color={palette.primary} />
                </Pressable>
              )}
              <TextInput
                accessibilityLabel="Üzenet szövege"
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={() => void handleSend()}
                placeholder="Írj egy üzenetet…"
                placeholderTextColor={palette.textMuted}
                returnKeyType="send"
                style={styles.input}
              />
              {sending ? (
                <View style={styles.send}>
                  <ActivityIndicator color="#FFFFFF" />
                </View>
              ) : hasDraft ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={editing ? 'Módosítás mentése' : 'Üzenet küldése'}
                  onPress={() => void handleSend()}
                  style={styles.send}
                >
                  <Ionicons name={editing ? 'checkmark' : 'send'} size={18} color="#FFFFFF" />
                </Pressable>
              ) : editing ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Szerkesztés elvetése"
                  onPress={cancelEdit}
                  style={styles.send}
                >
                  <Ionicons name="close" size={20} color="#FFFFFF" />
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hangüzenet felvétele"
                  onPress={() => void startRecording()}
                  style={styles.send}
                >
                  <Ionicons name="mic" size={20} color="#FFFFFF" />
                </Pressable>
              )}
            </View>
          </View>
        )}
      </KeyboardAvoidingView>

      <ActionSheet
        visible={actionMessage !== null}
        title="Üzenet"
        subtitle={actionMessage?.body || (actionMessage?.attachments.length ? 'Csatolmány' : undefined)}
        actions={messageActions}
        onClose={() => setActionMessage(null)}
        palette={palette}
      />

      <ConfirmDialog
        visible={deleteTarget !== null}
        title="Üzenet törlése"
        message="Az üzenet mindenki számára törlődik a beszélgetésből, a csatolmányokkal együtt."
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) performDelete(target);
        }}
        palette={palette}
      />

      <Modal
        visible={viewerImage !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setViewerImage(null)}
      >
        <View style={styles.viewer}>
          {viewerImage ? (
            <Image
              accessibilityLabel={viewerImage.name}
              source={{ uri: viewerImage.uri }}
              resizeMode="contain"
              style={{ width, height: height * 0.82 }}
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Képnézegető bezárása"
            onPress={() => setViewerImage(null)}
            style={[styles.viewerClose, { top: insets.top + spacing.md }]}
          >
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Pressable>
          {viewerImage ? (
            <View style={[styles.viewerCaption, { bottom: insets.bottom + spacing.lg }]}>
              <Text numberOfLines={1} style={styles.viewerCaptionText}>
                {viewerImage.name}
              </Text>
            </View>
          ) : null}
        </View>
      </Modal>

      <Modal
        visible={attachMenuVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAttachMenuVisible(false)}
      >
        <Pressable
          accessibilityLabel="Menü bezárása"
          onPress={() => setAttachMenuVisible(false)}
          style={styles.menuOverlay}
        >
          <View style={[styles.menu, { paddingBottom: insets.bottom + spacing.lg }]}>
            <View style={styles.handle} />
            <Text style={styles.menuTitle}>Csatolmány küldése</Text>
            {[
              { icon: 'images-outline' as const, label: 'Fotó vagy videó a galériából', onPress: pickFromLibrary },
              { icon: 'camera-outline' as const, label: 'Fényképezés / videófelvétel', onPress: takePhoto },
              { icon: 'document-text-outline' as const, label: 'Dokumentum', onPress: pickDocument },
            ].map((item) => (
              <Pressable
                key={item.label}
                accessibilityRole="button"
                onPress={() => void item.onPress()}
                style={({ pressed }) => [styles.menuRow, pressed && styles.menuPressed]}
              >
                <View style={styles.menuIcon}>
                  <Ionicons name={item.icon} size={22} color={palette.primary} />
                </View>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
              </Pressable>
            ))}
            <Text style={styles.menuHint}>Legfeljebb 25 MB fájlonként.</Text>
          </View>
        </Pressable>
      </Modal>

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
    </SafeAreaView>
  );
}

function createStyles(palette: Palette, isDark: boolean) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: palette.background },
    keyboard: { flex: 1 },
    pressed: { opacity: 0.7, transform: [{ scale: 0.96 }] },
    disabled: { opacity: 0.4 },

    header: {
      minHeight: 68,
      paddingHorizontal: spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: palette.border,
      backgroundColor: palette.surface,
    },
    identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginLeft: spacing.xs },
    identityText: { flex: 1 },
    headerAvatar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
    headerInitial: { fontSize: 18, fontWeight: '900' },
    headerTitle: { color: palette.textPrimary, fontSize: 16, fontWeight: '900' },
    headerSubtitle: { marginTop: 1, color: palette.textMuted, fontSize: 11, fontWeight: '800' },
    headerButton: {
      width: 38,
      height: 38,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 19,
      backgroundColor: palette.primarySoft,
    },

    messages: { padding: spacing.lg, paddingBottom: spacing.xl },
    encryption: {
      alignSelf: 'center',
      marginBottom: spacing.md,
      paddingHorizontal: 12,
      paddingVertical: 6,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderRadius: radius.round,
      backgroundColor: palette.surfaceElevated,
    },
    encryptionText: { color: palette.textMuted, fontSize: 10, fontWeight: '800' },
    status: { paddingVertical: spacing.md, color: palette.textMuted, textAlign: 'center', fontSize: 13 },
    error: { color: palette.danger, textAlign: 'center' },
    emptyChat: { alignItems: 'center', paddingTop: spacing.xl, gap: spacing.xs },
    emptyChatIcon: {
      width: 68,
      height: 68,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 34,
      backgroundColor: palette.primarySoft,
    },

    dayRow: { marginVertical: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    dayLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: palette.border },
    dayText: {
      color: palette.textMuted,
      fontSize: 11,
      fontWeight: '900',
      textTransform: 'capitalize',
    },

    messageRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
    messageRowMine: { justifyContent: 'flex-end' },
    avatarSlot: { width: 30 },
    messageBlock: { flexShrink: 1, maxWidth: '82%', alignItems: 'flex-start', gap: 3 },
    mineBlock: { alignItems: 'flex-end' },
    author: { marginLeft: 4, marginBottom: 1, fontSize: 11, fontWeight: '900' },
    bubble: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 20,
    },
    theirBubble: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      ...shadows.card,
    },
    theirBubbleTail: { borderBottomLeftRadius: 6 },
    myBubble: { backgroundColor: palette.primary },
    myBubbleTail: { borderBottomRightRadius: 6 },
    editingBubble: { opacity: 0.55 },
    messageText: { fontSize: 15, lineHeight: 21 },
    timeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 4 },
    time: { color: palette.textMuted, fontSize: 10, fontWeight: '700' },

    participantsCard: {
      marginTop: spacing.xl,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
    },
    participantsTitle: { marginBottom: spacing.xs, color: palette.textPrimary, fontSize: 15, fontWeight: '900' },
    participant: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    participantName: { flex: 1, color: palette.textPrimary, fontSize: 14, fontWeight: '800' },
    onlineBadge: { width: 9, height: 9, borderRadius: 5, backgroundColor: palette.success },

    composerWrap: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: palette.border,
      backgroundColor: palette.surface,
    },
    editBanner: {
      marginHorizontal: spacing.md,
      marginTop: spacing.sm,
      padding: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: palette.primarySoft,
    },
    editBar: { width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: palette.primary },
    editBannerText: { flex: 1 },
    editTitle: { color: palette.primary, fontSize: 12, fontWeight: '900' },
    editPreview: { marginTop: 1, color: palette.textSecondary, fontSize: 12 },
    composer: {
      minHeight: 64,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    input: {
      flex: 1,
      minHeight: 44,
      paddingHorizontal: spacing.lg,
      color: palette.textPrimary,
      fontSize: 15,
      borderRadius: radius.round,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.background,
    },
    send: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 22,
      backgroundColor: palette.primary,
      ...shadows.floating,
    },
    iconButton: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
    recordingInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
    recordingDot: { width: 10, height: 10, borderRadius: 5 },
    recordingTime: { color: palette.textPrimary, fontSize: 18, fontWeight: '900' },
    recordingLabel: { color: palette.textMuted, fontSize: 12, fontWeight: '700' },

    handle: {
      alignSelf: 'center',
      width: 44,
      height: 5,
      marginBottom: spacing.sm,
      borderRadius: 3,
      backgroundColor: palette.borderStrong,
    },
    menuOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: isDark ? 'rgba(3, 10, 24, 0.78)' : 'rgba(23, 43, 77, 0.4)',
    },
    menu: {
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.sm,
      gap: spacing.xs,
      borderTopWidth: 1,
      borderColor: palette.border,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      backgroundColor: palette.surface,
    },
    menuTitle: { marginBottom: spacing.xs, color: palette.textPrimary, fontSize: 19, fontWeight: '900' },
    menuRow: {
      minHeight: 60,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: palette.border,
    },
    menuPressed: { opacity: 0.7 },
    menuIcon: {
      width: 42,
      height: 42,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 21,
      backgroundColor: palette.primarySoft,
    },
    menuLabel: { flex: 1, color: palette.textPrimary, fontSize: 14, fontWeight: '800' },
    menuHint: { marginTop: spacing.sm, color: palette.textMuted, fontSize: 11, textAlign: 'center' },

    viewer: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(8, 18, 35, 0.97)' },
    viewerClose: {
      position: 'absolute',
      zIndex: 2,
      right: spacing.lg,
      width: 46,
      height: 46,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.round,
      backgroundColor: 'rgba(255,255,255,0.16)',
    },
    viewerCaption: {
      position: 'absolute',
      alignSelf: 'center',
      maxWidth: '80%',
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: radius.round,
      backgroundColor: 'rgba(255,255,255,0.16)',
    },
    viewerCaptionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  });
}