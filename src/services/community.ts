import { supabase } from '@/lib/supabase';

export const COMMUNITY_BUCKET = 'community-media';

export const COMMUNITY_REACTION_TYPES = ['like', 'love', 'sad', 'hug', 'angry'] as const;
export type CommunityReactionType = (typeof COMMUNITY_REACTION_TYPES)[number];

export const communityReactionOptions: {
  type: CommunityReactionType;
  emoji: string;
  label: string;
  color: string;
}[] = [
  { type: 'like', emoji: '👍', label: 'Tetszik', color: '#3478F6' },
  { type: 'love', emoji: '❤️', label: 'Szív', color: '#E64B70' },
  { type: 'sad', emoji: '😢', label: 'Szomorú', color: '#E8A838' },
  { type: 'hug', emoji: '🤗', label: 'Ölelés', color: '#9B6BE8' },
  { type: 'angry', emoji: '😡', label: 'Dühítő', color: '#E05252' },
];

export type CommunityPost = {
  id: string;
  family_id: string;
  author_profile_id: string;
  body: string;
  media_path: string | null;
  created_at: string;
  edited_at: string | null;
  author_name: string;
  media_url: string | null;
  reaction_count: number;
  liked_by_me: boolean;
  my_reaction: CommunityReactionType | null;
  reaction_counts: Record<CommunityReactionType, number>;
  comment_count: number;
};

export type CommunityComment = {
  id: string;
  post_id: string;
  author_profile_id: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  author_name: string;
};

type PostRow = {
  id: string;
  family_id: string;
  author_profile_id: string;
  body: string;
  media_path: string | null;
  created_at: string;
  edited_at?: string | null;
  author: { display_name: string } | { display_name: string }[] | null;
};

type ReactionRow = {
  post_id: string;
  profile_id: string;
  reaction_type: CommunityReactionType;
};

function authorName(author: PostRow['author']) {
  const value = Array.isArray(author) ? author[0] : author;
  return value?.display_name ?? 'Családtag';
}

function summarizeReactions(reactions: ReactionRow[], postId: string, myProfileId: string | null) {
  const counts = Object.fromEntries(
    COMMUNITY_REACTION_TYPES.map((type) => [type, 0]),
  ) as Record<CommunityReactionType, number>;
  let myReaction: CommunityReactionType | null = null;
  let total = 0;

  reactions.forEach((reaction) => {
    if (reaction.post_id !== postId) return;
    counts[reaction.reaction_type] += 1;
    total += 1;
    if (reaction.profile_id === myProfileId) myReaction = reaction.reaction_type;
  });

  return { counts, myReaction, total };
}

export async function signMediaPaths(paths: string[]) {
  const unique = [...new Set(paths.filter(Boolean))];
  const result = new Map<string, string>();
  if (unique.length === 0) return result;
  const { data, error } = await supabase.storage.from(COMMUNITY_BUCKET).createSignedUrls(unique, 60 * 60);
  if (error) throw error;
  data?.forEach((entry) => {
    if (entry.path && entry.signedUrl) result.set(entry.path, entry.signedUrl);
  });
  return result;
}

export async function uploadCommunityImage(familyId: string, uri: string, mimeType?: string | null) {
  const extension = (mimeType?.split('/')[1] ?? uri.split('.').pop() ?? 'jpg').replace('jpeg', 'jpg');
  const path = `${familyId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const response = await fetch(uri);
  const buffer = await response.arrayBuffer();
  const { error } = await supabase.storage.from(COMMUNITY_BUCKET).upload(path, buffer, {
    contentType: mimeType ?? 'image/jpeg',
  });
  if (error) throw error;
  return path;
}

export async function getCommunityPosts(familyId: string, myProfileId: string | null) {
  const { data, error } = await supabase
    .from('community_posts')
    .select('id, family_id, author_profile_id, body, media_path, created_at, edited_at, author:profiles!author_profile_id(display_name)')
    .eq('family_id', familyId)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw error;
  const rows = (data ?? []) as unknown as PostRow[];
  if (rows.length === 0) return [] as CommunityPost[];

  const ids = rows.map((row) => row.id);
  const [reactions, comments, urls] = await Promise.all([
    supabase.from('community_reactions').select('post_id, profile_id, reaction_type').in('post_id', ids),
    supabase.from('community_comments').select('post_id').in('post_id', ids),
    signMediaPaths(rows.map((row) => row.media_path ?? '')),
  ]);
  if (reactions.error) throw reactions.error;
  if (comments.error) throw comments.error;

  const reactionRows = (reactions.data ?? []) as ReactionRow[];
  const commentCount = new Map<string, number>();
  (comments.data ?? []).forEach((item) => {
    commentCount.set(item.post_id, (commentCount.get(item.post_id) ?? 0) + 1);
  });

  return rows.map<CommunityPost>((row) => {
    const reactions = summarizeReactions(reactionRows, row.id, myProfileId);
    return {
      id: row.id,
      family_id: row.family_id,
      author_profile_id: row.author_profile_id,
      body: row.body,
      media_path: row.media_path,
      created_at: row.created_at,
      edited_at: row.edited_at ?? null,
      author_name: authorName(row.author),
      media_url: row.media_path ? (urls.get(row.media_path) ?? null) : null,
      reaction_count: reactions.total,
      liked_by_me: reactions.myReaction === 'love',
      my_reaction: reactions.myReaction,
      reaction_counts: reactions.counts,
      comment_count: commentCount.get(row.id) ?? 0,
    };
  });
}

export async function getCommunityPostsByIds(ids: string[], myProfileId: string | null) {
  if (ids.length === 0) return [] as CommunityPost[];
  const { data, error } = await supabase
    .from('community_posts')
    .select('id, family_id, author_profile_id, body, media_path, created_at, edited_at, author:profiles!author_profile_id(display_name)')
    .in('id', ids)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as unknown as PostRow[];
  const urls = await signMediaPaths(rows.map((row) => row.media_path ?? ''));
  const { data: reactions, error: reactionError } = await supabase
    .from('community_reactions')
    .select('post_id, profile_id, reaction_type')
    .in('post_id', ids);
  const { data: comments, error: commentError } = await supabase
    .from('community_comments')
    .select('post_id')
    .in('post_id', ids);
  if (reactionError) throw reactionError;
  if (commentError) throw commentError;
  const reactionRows = (reactions ?? []) as ReactionRow[];
  return rows.map<CommunityPost>((row) => {
    const reactions = summarizeReactions(reactionRows, row.id, myProfileId);
    return {
      id: row.id,
      family_id: row.family_id,
      author_profile_id: row.author_profile_id,
      body: row.body,
      media_path: row.media_path,
      created_at: row.created_at,
      edited_at: row.edited_at ?? null,
      author_name: authorName(row.author),
      media_url: row.media_path ? (urls.get(row.media_path) ?? null) : null,
      reaction_count: reactions.total,
      liked_by_me: reactions.myReaction === 'love',
      my_reaction: reactions.myReaction,
      reaction_counts: reactions.counts,
      comment_count: (comments ?? []).filter((item) => item.post_id === row.id).length,
    };
  });
}

export async function createCommunityPost(input: {
  familyId: string;
  profileId: string;
  body: string;
  image?: { uri: string; mimeType?: string | null } | null;
}) {
  const mediaPath = input.image
    ? await uploadCommunityImage(input.familyId, input.image.uri, input.image.mimeType)
    : null;
  const { error } = await supabase.from('community_posts').insert({
    family_id: input.familyId,
    author_profile_id: input.profileId,
    body: input.body.trim(),
    media_path: mediaPath,
  });
  if (error) throw error;
}

export async function deleteCommunityPost(postId: string, mediaPath?: string | null) {
  const { error } = await supabase.from('community_posts').delete().eq('id', postId);
  if (error) throw error;
  if (mediaPath) await supabase.storage.from(COMMUNITY_BUCKET).remove([mediaPath]);
}

export async function setPostReaction(
  postId: string,
  profileId: string,
  reactionType: CommunityReactionType | null,
) {
  if (reactionType) {
    const { error } = await supabase
      .from('community_reactions')
      .upsert(
        { post_id: postId, profile_id: profileId, reaction_type: reactionType },
        { onConflict: 'post_id,profile_id' },
      );
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from('community_reactions')
    .delete()
    .eq('post_id', postId)
    .eq('profile_id', profileId);
  if (error) throw error;
}

export async function getPostComments(postId: string) {
  const { data, error } = await supabase
    .from('community_comments')
    .select('id, post_id, author_profile_id, body, created_at, edited_at, author:profiles!author_profile_id(display_name)')
    .eq('post_id', postId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return ((data ?? []) as unknown as (Omit<CommunityComment, 'author_name'> & { author: PostRow['author'] })[]).map(
    (row) => ({
      id: row.id,
      post_id: row.post_id,
      author_profile_id: row.author_profile_id,
      body: row.body,
      created_at: row.created_at,
      edited_at: row.edited_at ?? null,
      author_name: authorName(row.author),
    }),
  );
}

export async function addPostComment(postId: string, profileId: string, body: string) {
  const { error } = await supabase
    .from('community_comments')
    .insert({ post_id: postId, author_profile_id: profileId, body: body.trim() });
  if (error) throw error;
}

export async function deletePostComment(commentId: string) {
  const { error } = await supabase.from('community_comments').delete().eq('id', commentId);
  if (error) throw error;
}

/** Bejegyzés szerkesztése: szöveg, és opcionálisan a fotó cseréje vagy eltávolítása. */
export async function updateCommunityPost(input: {
  postId: string;
  familyId: string;
  body: string;
  currentMediaPath: string | null;
  removeImage?: boolean;
  newImage?: { uri: string; mimeType?: string | null } | null;
}) {
  let mediaPath = input.currentMediaPath;
  let uploaded: string | null = null;
  if (input.newImage) {
    uploaded = await uploadCommunityImage(input.familyId, input.newImage.uri, input.newImage.mimeType);
    mediaPath = uploaded;
  } else if (input.removeImage) {
    mediaPath = null;
  }
  const { error } = await supabase
    .from('community_posts')
    .update({ body: input.body.trim(), media_path: mediaPath, edited_at: new Date().toISOString() })
    .eq('id', input.postId);
  if (error) {
    if (uploaded) await supabase.storage.from(COMMUNITY_BUCKET).remove([uploaded]);
    throw error;
  }
  if (input.currentMediaPath && input.currentMediaPath !== mediaPath) {
    await supabase.storage.from(COMMUNITY_BUCKET).remove([input.currentMediaPath]); // a régi fotó törlése (best effort)
  }
}

export async function updatePostComment(commentId: string, body: string) {
  const { error } = await supabase
    .from('community_comments')
    .update({ body: body.trim(), edited_at: new Date().toISOString() })
    .eq('id', commentId);
  if (error) throw error;
}
