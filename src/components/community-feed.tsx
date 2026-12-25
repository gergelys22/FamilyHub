import { ActionSheet, ConfirmDialog, type SheetAction } from '@/components/action-sheet';
import {
  Avatar,
  EmptyBlock,
  FormInput,
  PrimaryButton,
  Sheet,
  sharedStyles,
  timeAgo,
  useFamilyId,
  usePalette,
} from '@/components/community-shared';
import { radius, shadows, spacing } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';
import {
  addPostComment,
  createCommunityPost,
  deleteCommunityPost,
  deletePostComment,
  getCommunityPosts,
  getPostComments,
  communityReactionOptions,
  setPostReaction,
  updateCommunityPost,
  updatePostComment,
  type CommunityComment,
  type CommunityPost,
  type CommunityReactionType,
} from '@/services/community';
import type { FavoriteType } from '@/services/favorites';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type FavoriteApi = {
  isFavorite: (type: FavoriteType, id: string) => boolean;
  toggleFavorite: (type: FavoriteType, id: string) => Promise<void>;
};

/* ------------------------------------------------------------------ */
/* Hozzászólások                                                       */
/* ------------------------------------------------------------------ */

function CommentsSheet({
  post,
  onClose,
  onChanged,
  inline = false,
}: {
  post: CommunityPost | null;
  onClose: () => void;
  onChanged: () => void;
  inline?: boolean;
}) {
  const { palette } = usePalette();
  const { profile } = useAuth();
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [loading, setLoading] = useState(post !== null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [deleteComment, setDeleteComment] = useState<CommunityComment | null>(null);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  function notify(title: string, message: string) {
    setNotice({ title, message });
  }
  const postId = post?.id ?? null;

  useEffect(() => {
    if (!postId) return;
    let active = true;
    void getPostComments(postId)
      .then((items) => {
        if (active) {
          setComments(items);
          setLoadError(null);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setLoadError(caught instanceof Error ? caught.message : 'A hozzászólások betöltése sikertelen.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [postId, version]);

  async function send() {
    if (!postId || !profile?.id || !text.trim()) return;
    setBusy(true);
    try {
      await addPostComment(postId, profile.id, text);
      setText('');
      setVersion((current) => current + 1);
      onChanged();
    } catch (caught) {
      notify('A hozzászólás nem küldhető el', caught instanceof Error ? caught.message : 'Próbáld újra.');
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(comment: CommunityComment) {
    if (!editText.trim()) return;
    try {
      if (editText.trim() !== comment.body) await updatePostComment(comment.id, editText);
      setEditingId(null);
      setVersion((current) => current + 1);
      onChanged();
    } catch (caught) {
      notify('A módosítás sikertelen', caught instanceof Error ? caught.message : 'Próbáld újra.');
    }
  }

  async function confirmDeleteComment() {
    const comment = deleteComment;
    if (!comment) return;
    setDeleteComment(null);
    try {
      await deletePostComment(comment.id);
      setVersion((current) => current + 1);
      onChanged();
    } catch (caught) {
      notify('Hiba', caught instanceof Error ? caught.message : 'A törlés sikertelen.');
    }
  }

  const content = (
    <>
      {loading && comments.length === 0 ? <ActivityIndicator color={palette.primary} /> : null}
      {loadError ? <Text style={[feedStyles.noComments, { color: palette.danger }]}>{loadError}</Text> : null}
      {!loading && comments.length === 0 ? (
        <Text style={[feedStyles.noComments, { color: palette.textMuted }]}>
          Még nincs hozzászólás. Légy te az első!
        </Text>
      ) : null}
      {comments.map((comment) => (
        <View key={comment.id} style={feedStyles.commentRow}>
          <Avatar name={comment.author_name} size={34} />
          <View style={[feedStyles.commentBubble, { backgroundColor: palette.surfaceElevated }]}>
            <View style={feedStyles.commentHeader}>
              <Text style={[feedStyles.commentName, { color: palette.textPrimary }]}>{comment.author_name}</Text>
              <Text style={[feedStyles.commentTime, { color: palette.textMuted }]}>
                {timeAgo(comment.created_at)}
                {comment.edited_at ? ' · szerkesztve' : ''}
              </Text>
            </View>
            {editingId === comment.id ? (
              <View style={feedStyles.commentEdit}>
                <FormInput value={editText} onChangeText={setEditText} multiline maxLength={1000} />
                <View style={feedStyles.commentEditActions}>
                  <Pressable onPress={() => setEditingId(null)} hitSlop={8}>
                    <Text style={[feedStyles.commentText, { color: palette.textMuted }]}>Mégse</Text>
                  </Pressable>
                  <Pressable onPress={() => void saveEdit(comment)} hitSlop={8}>
                    <Text style={[feedStyles.commentText, { color: palette.primary, fontWeight: '900' }]}>Mentés</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Text style={[feedStyles.commentText, { color: palette.textPrimary }]}>{comment.body}</Text>
            )}
          </View>
          {comment.author_profile_id === profile?.id && editingId !== comment.id ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Hozzászólás szerkesztése"
              hitSlop={8}
              onPress={() => {
                setEditingId(comment.id);
                setEditText(comment.body);
              }}
            >
              <Ionicons name="pencil-outline" size={16} color={palette.textMuted} />
            </Pressable>
          ) : null}
          {comment.author_profile_id === profile?.id ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Hozzászólás törlése"
              hitSlop={8}
              onPress={() => setDeleteComment(comment)}
            >
              <Ionicons name="trash-outline" size={16} color={palette.textMuted} />
            </Pressable>
          ) : null}
        </View>
      ))}
      <View style={feedStyles.commentComposer}>
        <FormInput
          value={text}
          onChangeText={setText}
          placeholder="Írj hozzászólást…"
          style={feedStyles.flex}
          maxLength={1000}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hozzászólás küldése"
          disabled={busy || !text.trim()}
          onPress={() => void send()}
          style={({ pressed }) => [
            feedStyles.sendButton,
            { backgroundColor: palette.primary },
            (busy || !text.trim()) && sharedStyles.disabled,
            pressed && sharedStyles.pressed,
          ]}
        >
          <Ionicons name="send" size={18} color="#FFFFFF" />
        </Pressable>
      </View>

      <ConfirmDialog
        visible={deleteComment !== null}
        title="Hozzászólás törlése"
        message="Biztosan törlöd?"
        onConfirm={() => void confirmDeleteComment()}
        onCancel={() => setDeleteComment(null)}
        palette={palette}
      />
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
    </>
  );

  return inline ? (
    <View style={feedStyles.inlineComments}>{content}</View>
  ) : (
    <Sheet visible={post !== null} onClose={onClose} title="Hozzászólások" icon="chatbubbles" maxHeight="85%">
      {content}
    </Sheet>
  );
}

function ReactionButtons({
  post,
  onReaction,
  showLabels = false,
}: {
  post: CommunityPost;
  onReaction: (type: CommunityReactionType) => void;
  showLabels?: boolean;
}) {
  const { palette } = usePalette();

  return (
    <View style={[feedStyles.reactionRow, showLabels && feedStyles.reactionRowLabeled]}>
      {communityReactionOptions.map((option) => {
        const selected = post.my_reaction === option.type;
        const count = post.reaction_counts[option.type];
        return (
          <Pressable
            key={option.type}
            accessibilityRole="button"
            accessibilityLabel={`${option.label} reakció${count > 0 ? `, ${count}` : ''}`}
            accessibilityState={{ selected }}
            onPress={() => onReaction(option.type)}
            style={[
              feedStyles.reactionButton,
              showLabels && feedStyles.reactionButtonLabeled,
              {
                backgroundColor: selected ? `${option.color}20` : palette.surfaceElevated,
                borderColor: selected ? `${option.color}80` : palette.border,
              },
            ]}
          >
            <Text style={feedStyles.reactionEmoji}>{option.emoji}</Text>
            {showLabels ? (
              <Text style={[feedStyles.reactionLabel, { color: selected ? option.color : palette.textSecondary }]}>
                {option.label}
              </Text>
            ) : count > 0 ? (
              <Text style={[feedStyles.reactionCount, { color: selected ? option.color : palette.textMuted }]}>
                {count}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function PostDetailsSheet({
  post,
  onClose,
  onImagePress,
  onReaction,
  onChanged,
}: {
  post: CommunityPost | null;
  onClose: () => void;
  onImagePress: (uri: string) => void;
  onReaction: (postId: string, type: CommunityReactionType) => void;
  onChanged: () => void;
}) {
  const { palette } = usePalette();
  const mediaUrl = post?.media_url;

  return (
    <Sheet
      visible={post !== null}
      onClose={onClose}
      title="Bejegyzés részletei"
      icon="chatbubble-ellipses"
      maxHeight="92%"
    >
      {post ? (
        <View style={feedStyles.detailsContent}>
          <View style={feedStyles.postHeader}>
            <Avatar name={post.author_name} size={44} />
            <View style={feedStyles.flex}>
              <Text style={[feedStyles.author, { color: palette.textPrimary }]}>{post.author_name}</Text>
              <Text style={[feedStyles.time, { color: palette.textMuted }]}>
                {timeAgo(post.created_at)}
                {post.edited_at ? ' · szerkesztve' : ''}
              </Text>
            </View>
          </View>
          {post.body ? <Text style={[feedStyles.detailsBody, { color: palette.textPrimary }]}>{post.body}</Text> : null}
          {mediaUrl ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bejegyzés képének teljes képernyős megnyitása"
              onPress={() => onImagePress(mediaUrl)}
            >
              <Image source={{ uri: mediaUrl }} style={[feedStyles.detailsMedia, { backgroundColor: palette.surfaceMuted }]} />
            </Pressable>
          ) : null}
          <ReactionButtons
            post={post}
            showLabels
            onReaction={(type) => onReaction(post.id, type)}
          />
          <View style={[feedStyles.detailsDivider, { backgroundColor: palette.border }]} />
          <View style={feedStyles.detailsCommentsHeader}>
            <Text style={[feedStyles.detailsCommentsTitle, { color: palette.textPrimary }]}>Hozzászólások</Text>
            <Text style={[feedStyles.commentTime, { color: palette.textMuted }]}>{post.comment_count}</Text>
          </View>
          <CommentsSheet
            key={post.id}
            post={post}
            inline
            onClose={() => undefined}
            onChanged={onChanged}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Új bejegyzés                                                        */
/* ------------------------------------------------------------------ */

export function NewPostModal({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { palette } = usePalette();
  const { profile } = useAuth();
  const { familyId } = useFamilyId();
  const [body, setBody] = useState('');
  const [image, setImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  function notify(title: string, message: string) {
    setNotice({ title, message });
  }

  async function pickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      notify('Engedély szükséges', 'A fotó kiválasztásához engedélyezd a fotókönyvtár hozzáférést.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) setImage(result.assets[0] ?? null);
  }

  async function publish() {
    if (!familyId || !profile?.id) return;
    if (!body.trim() && !image) {
      notify('Üres bejegyzés', 'Írj valamit, vagy válassz egy fotót.');
      return;
    }
    setBusy(true);
    try {
      await createCommunityPost({
        familyId,
        profileId: profile.id,
        body,
        image: image ? { uri: image.uri, mimeType: image.mimeType } : null,
      });
      setBody('');
      setImage(null);
      onSaved();
      onClose();
    } catch (caught) {
      notify('A bejegyzés nem tehető közzé', caught instanceof Error ? caught.message : 'Próbáld újra.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Új bejegyzés" icon="create">
      <FormInput
        value={body}
        onChangeText={setBody}
        placeholder="Mi történt ma a családban?"
        multiline
        maxLength={2000}
      />
      {image ? (
        <View style={feedStyles.previewWrap}>
          <Image source={{ uri: image.uri }} style={feedStyles.preview} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fotó eltávolítása"
            onPress={() => setImage(null)}
            style={feedStyles.previewRemove}
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => void pickImage()}
          style={({ pressed }) => [
            feedStyles.photoButton,
            { backgroundColor: palette.primarySoft },
            pressed && sharedStyles.pressed,
          ]}
        >
          <Ionicons name="image-outline" size={20} color={palette.primary} />
          <Text style={[feedStyles.photoButtonText, { color: palette.primary }]}>Fotó hozzáadása (opcionális)</Text>
        </Pressable>
      )}
      <PrimaryButton label="Közzététel" icon="paper-plane" busy={busy} onPress={() => void publish()} />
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
    </Sheet>
  );
}

export function EditPostModal({
  post,
  onClose,
  onSaved,
}: {
  post: CommunityPost;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { palette } = usePalette();
  const [body, setBody] = useState(post.body);
  const [newImage, setNewImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  function notify(title: string, message: string) {
    setNotice({ title, message });
  }
  const previewUri = newImage?.uri ?? (removeImage ? null : post.media_url);

  async function pickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      notify('Engedély szükséges', 'A fotó kiválasztásához engedélyezd a fotókönyvtár hozzáférést.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) {
      setNewImage(result.assets[0] ?? null);
      setRemoveImage(false);
    }
  }

  async function save() {
    if (!body.trim() && !previewUri) {
      notify('Üres bejegyzés', 'Írj valamit, vagy tarts meg egy fotót.');
      return;
    }
    setBusy(true);
    try {
      await updateCommunityPost({
        postId: post.id,
        familyId: post.family_id,
        body,
        currentMediaPath: post.media_path,
        removeImage,
        newImage: newImage ? { uri: newImage.uri, mimeType: newImage.mimeType } : null,
      });
      onSaved();
      onClose();
    } catch (caught) {
      notify('A módosítás sikertelen', caught instanceof Error ? caught.message : 'Próbáld újra.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible onClose={onClose} title="Bejegyzés szerkesztése" icon="create">
      <FormInput value={body} onChangeText={setBody} placeholder="Szöveg" multiline maxLength={2000} />
      {previewUri ? (
        <View style={feedStyles.previewWrap}>
          <Image source={{ uri: previewUri }} style={feedStyles.preview} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fotó eltávolítása"
            onPress={() => {
              setNewImage(null);
              setRemoveImage(true);
            }}
            style={feedStyles.previewRemove}
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => void pickImage()}
        style={({ pressed }) => [feedStyles.photoButton, { backgroundColor: palette.primarySoft }, pressed && sharedStyles.pressed]}
      >
        <Ionicons name="image-outline" size={20} color={palette.primary} />
        <Text style={[feedStyles.photoButtonText, { color: palette.primary }]}>
          {previewUri ? 'Fotó cseréje' : 'Fotó hozzáadása'}
        </Text>
      </Pressable>
      <PrimaryButton label="Mentés" icon="checkmark" busy={busy} onPress={() => void save()} />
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
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Hírfolyam                                                           */
/* ------------------------------------------------------------------ */

export function FeedTab({
  refreshToken,
  onCompose,
  favorites,
}: {
  refreshToken: number;
  onCompose: () => void;
  favorites: FavoriteApi;
}) {
  const { palette } = usePalette();
  const { profile } = useAuth();
  const profileId = profile?.id ?? null;
  const { familyId, loading: familyLoading } = useFamilyId();
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [commentPost, setCommentPost] = useState<CommunityPost | null>(null);
  const [detailsPostId, setDetailsPostId] = useState<string | null>(null);
  const [imageViewerUri, setImageViewerUri] = useState<string | null>(null);
  const [returnToDetailsId, setReturnToDetailsId] = useState<string | null>(null);
  const [editPost, setEditPost] = useState<CommunityPost | null>(null);
  const [menuPost, setMenuPost] = useState<CommunityPost | null>(null);
  const [deletePost, setDeletePost] = useState<CommunityPost | null>(null);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  function notify(title: string, message: string) {
    setNotice({ title, message });
  }
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imageTransition = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const detailsPost = posts.find((post) => post.id === detailsPostId) ?? null;

  useEffect(
    () => () => {
      if (imageTransition.current) clearTimeout(imageTransition.current);
    },
    [],
  );

  useEffect(() => {
    if (!familyId) return;
    let active = true;
    void getCommunityPosts(familyId, profileId)
      .then((items) => {
        if (!active) return;
        setPosts(items);
        setError(null);
        setCommentPost((current) => (current ? (items.find((item) => item.id === current.id) ?? current) : current));
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : 'A hírfolyam betöltése sikertelen.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [familyId, profileId, refreshToken, version]);

  // Valós idejű frissítés: új bejegyzés, reakció vagy hozzászólás érkezésekor újratöltünk.
  useEffect(() => {
    if (!familyId) return;
    function bump() {
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(() => setVersion((current) => current + 1), 400);
    }
    const channel = supabase
      .channel(`community-feed:${familyId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'community_posts' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'community_comments' }, bump)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'community_reactions' }, bump)
      .subscribe();
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
      void supabase.removeChannel(channel);
    };
  }, [familyId]);

  function reactToPost(postId: string, type: CommunityReactionType) {
    if (!profileId) return;
    const post = posts.find((item) => item.id === postId);
    if (!post) return;
    const next = post.my_reaction === type ? null : type;
    const reactionCounts = { ...post.reaction_counts };
    if (post.my_reaction) reactionCounts[post.my_reaction] = Math.max(0, reactionCounts[post.my_reaction] - 1);
    if (next) reactionCounts[next] += 1;
    const reactionCount = Object.values(reactionCounts).reduce((total, count) => total + count, 0);

    setPosts((current) =>
      current.map((item) =>
        item.id === postId
          ? {
              ...item,
              my_reaction: next,
              liked_by_me: next === 'love',
              reaction_counts: reactionCounts,
              reaction_count: reactionCount,
            }
          : item,
      ),
    );
    void setPostReaction(postId, profileId, next).catch((caught: unknown) => {
      notify('A reakció mentése sikertelen', caught instanceof Error ? caught.message : 'Próbáld újra.');
      setVersion((current) => current + 1);
    });
  }

  function openImageViewer(uri: string) {
    setReturnToDetailsId(detailsPostId);
    setDetailsPostId(null);
    if (imageTransition.current) clearTimeout(imageTransition.current);
    imageTransition.current = setTimeout(() => {
      setImageViewerUri(uri);
      imageTransition.current = null;
    }, 300);
  }

  function closeImageViewer() {
    setImageViewerUri(null);
    const postId = returnToDetailsId;
    setReturnToDetailsId(null);
    if (!postId) return;
    if (imageTransition.current) clearTimeout(imageTransition.current);
    imageTransition.current = setTimeout(() => {
      setDetailsPostId(postId);
      imageTransition.current = null;
    }, 250);
  }

  async function confirmDeletePost() {
    const post = deletePost;
    if (!post) return;
    setDeletePost(null);
    try {
      await deleteCommunityPost(post.id, post.media_path);
      setVersion((current) => current + 1);
    } catch (caught) {
      notify('Hiba', caught instanceof Error ? caught.message : 'A törlés sikertelen.');
    }
  }

  const menuActions: SheetAction[] = menuPost
    ? [
        {
          key: 'edit',
          label: 'Szerkesztés',
          icon: 'create-outline',
          onPress: () => {
            const target = menuPost;
            setMenuPost(null);
            setTimeout(() => setEditPost(target), 250);
          },
        },
        {
          key: 'delete',
          label: 'Törlés',
          icon: 'trash-outline',
          destructive: true,
          onPress: () => {
            const target = menuPost;
            setMenuPost(null);
            setTimeout(() => setDeletePost(target), 250);
          },
        },
      ]
    : [];

  const myName = profile?.display_name ?? 'Én';

  return (
    <View style={feedStyles.list}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Új bejegyzés írása"
        onPress={onCompose}
        style={({ pressed }) => [
          feedStyles.composer,
          { backgroundColor: palette.surface, borderColor: palette.border },
          pressed && sharedStyles.pressed,
        ]}
      >
        <Avatar name={myName} size={42} />
        <Text style={[feedStyles.composerText, { color: palette.textMuted }]}>Mi történt ma a családban?</Text>
        <Ionicons name="image-outline" size={22} color={palette.primary} />
      </Pressable>

      {(loading || familyLoading) && posts.length === 0 ? (
        <ActivityIndicator color={palette.primary} size="large" style={feedStyles.loader} />
      ) : null}

      {error ? <EmptyBlock icon="alert-circle-outline" title="Hiba történt" text={error} /> : null}

      {!loading && !error && posts.length === 0 ? (
        <EmptyBlock
          icon="chatbubbles-outline"
          title="Még nincs bejegyzés"
          text="Oszd meg az első pillanatot a családdal."
          action={{ label: 'Bejegyzés írása', onPress: onCompose }}
        />
      ) : null}

      {posts.map((post) => {
        const mine = post.author_profile_id === profileId;
        const favorite = favorites.isFavorite('post', post.id);
        return (
          <View
            key={post.id}
            style={[feedStyles.post, { backgroundColor: palette.surface, borderColor: palette.border }, shadows.card]}
          >
            <View style={feedStyles.postHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Bejegyzés részleteinek megnyitása"
                onPress={() => setDetailsPostId(post.id)}
                style={feedStyles.postIdentity}
              >
                <Avatar name={post.author_name} size={40} />
                <View style={feedStyles.flex}>
                  <Text style={[feedStyles.author, { color: palette.textPrimary }]}>{post.author_name}</Text>
                  <Text style={[feedStyles.time, { color: palette.textMuted }]}>
                    {timeAgo(post.created_at)}
                    {post.edited_at ? ' · szerkesztve' : ''}
                  </Text>
                </View>
              </Pressable>
              {mine ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Bejegyzés műveletei"
                  hitSlop={10}
                  onPress={() => setMenuPost(post)}
                >
                  <Ionicons name="ellipsis-horizontal" size={20} color={palette.textMuted} />
                </Pressable>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Bejegyzés részleteinek megnyitása"
              onPress={() => setDetailsPostId(post.id)}
              style={({ pressed }) => [feedStyles.postPreview, pressed && sharedStyles.pressed]}
            >
              {post.body ? (
                <Text numberOfLines={5} style={[feedStyles.body, { color: palette.textPrimary }]}>
                  {post.body}
                </Text>
              ) : null}
              {post.media_url ? (
                <Image
                  source={{ uri: post.media_url }}
                  style={[feedStyles.media, { backgroundColor: palette.surfaceMuted }]}
                />
              ) : null}
              <Text style={[feedStyles.openDetails, { color: palette.primary }]}>Részletek és hozzászólások</Text>
            </Pressable>

            <View style={feedStyles.actions}>
              <ReactionButtons post={post} onReaction={(type) => reactToPost(post.id, type)} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hozzászólások megnyitása"
                onPress={() => setCommentPost(post)}
                style={feedStyles.action}
              >
                <Ionicons name="chatbubble-outline" size={20} color={palette.textSecondary} />
                <Text style={[feedStyles.actionText, { color: palette.textSecondary }]}>{post.comment_count}</Text>
              </Pressable>
              <View style={feedStyles.flex} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={favorite ? 'Eltávolítás a kedvencekből' : 'Mentés a kedvencek közé'}
                accessibilityState={{ selected: favorite }}
                onPress={() => void favorites.toggleFavorite('post', post.id)}
                hitSlop={8}
              >
                <Ionicons
                  name={favorite ? 'bookmark' : 'bookmark-outline'}
                  size={22}
                  color={favorite ? palette.primary : palette.textSecondary}
                />
              </Pressable>
            </View>
          </View>
        );
      })}

      {editPost ? (
        <EditPostModal
          key={editPost.id}
          post={editPost}
          onClose={() => setEditPost(null)}
          onSaved={() => setVersion((current) => current + 1)}
        />
      ) : null}

      <CommentsSheet
        key={commentPost?.id ?? 'no-comments'}
        post={commentPost}
        onClose={() => setCommentPost(null)}
        onChanged={() => setVersion((current) => current + 1)}
      />

      <PostDetailsSheet
        post={detailsPost}
        onClose={() => setDetailsPostId(null)}
        onImagePress={openImageViewer}
        onReaction={reactToPost}
        onChanged={() => setVersion((current) => current + 1)}
      />

      <Modal
        visible={imageViewerUri !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeImageViewer}
      >
        <View style={feedStyles.imageViewer}>
          {imageViewerUri ? (
            <Image
              source={{ uri: imageViewerUri }}
              resizeMode="contain"
              style={{ width, height: height * 0.84 }}
            />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Képnézegető bezárása"
            onPress={closeImageViewer}
            style={[feedStyles.imageViewerClose, { top: insets.top + spacing.md }]}
          >
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Pressable>
        </View>
      </Modal>

      <ActionSheet
        visible={menuPost !== null}
        title="Bejegyzés"
        subtitle={menuPost?.body ? menuPost.body.slice(0, 60) : undefined}
        actions={menuActions}
        onClose={() => setMenuPost(null)}
        palette={palette}
      />
      <ConfirmDialog
        visible={deletePost !== null}
        title="Bejegyzés törlése"
        message="Biztosan törlöd ezt a bejegyzést?"
        onConfirm={() => void confirmDeletePost()}
        onCancel={() => setDeletePost(null)}
        palette={palette}
      />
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
    </View>
  );
}

const feedStyles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: spacing.md },
  loader: { paddingVertical: 48 },
  composer: {
    minHeight: 64,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.xl,
  },
  composerText: { flex: 1, fontSize: 14, fontWeight: '700' },
  post: { padding: spacing.md, gap: spacing.md, borderWidth: 1, borderRadius: radius.xl },
  postHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  author: { fontSize: 14, fontWeight: '900' },
  time: { marginTop: 1, fontSize: 11, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22 },
  media: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  actionText: { fontSize: 13, fontWeight: '800' },
  noComments: { paddingVertical: spacing.lg, fontSize: 13, textAlign: 'center' },
  commentEdit: { gap: spacing.xs },
  commentEditActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.lg },
  commentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  commentBubble: { flex: 1, padding: spacing.md, gap: 3, borderRadius: radius.lg },
  commentHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  commentName: { fontSize: 12, fontWeight: '900' },
  commentTime: { fontSize: 10, fontWeight: '700' },
  commentText: { fontSize: 14, lineHeight: 20 },
  commentComposer: { marginTop: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sendButton: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 25 },
  inlineComments: { gap: spacing.md },
  detailsContent: { gap: spacing.md },
  detailsBody: { fontSize: 16, lineHeight: 24 },
  detailsMedia: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg },
  detailsDivider: { height: StyleSheet.hairlineWidth, marginVertical: spacing.xs },
  detailsCommentsHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  detailsCommentsTitle: { fontSize: 16, fontWeight: '900' },
  reactionRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reactionRowLabeled: { flexWrap: 'wrap', gap: spacing.xs },
  reactionButton: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderWidth: 1,
    borderRadius: radius.round,
  },
  reactionButtonLabeled: { minWidth: 0, height: 36, paddingHorizontal: spacing.sm },
  reactionEmoji: { fontSize: 16 },
  reactionCount: { fontSize: 9, fontWeight: '900' },
  reactionLabel: { fontSize: 11, fontWeight: '800' },
  previewWrap: { borderRadius: radius.lg, overflow: 'hidden' },
  preview: { width: '100%', aspectRatio: 4 / 3 },
  previewRemove: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: 'rgba(23, 43, 77, 0.78)',
  },
  photoButton: {
    minHeight: 50,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
  },
  photoButtonText: { flex: 1, fontWeight: '800' },
  postIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  postPreview: { gap: spacing.sm },
  openDetails: { fontSize: 11, fontWeight: '800' },
  imageViewer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(8, 18, 35, 0.97)',
  },
  imageViewerClose: {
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
});