import { Feather, Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MainHeader } from '@/components/MainHeader';
import { useColors } from '@/hooks/useColors';
import { TextInput } from 'react-native';
import {
  addPostComment,
  applyPostAction,
  consumeUploadSuccess,
  getPostInteraction,
  getPostVersion,
  getUserPosts,
  getCommunityPosts,
  registerPostSummary,
  sharePost,
  subscribeToPosts,
  togglePostLike,
  likePost,
  getPostComments,
  submitPostReport,
  isPostAvailable,
  setJobAvailability,
  refreshPostStore,
  deleteUserPost,
} from '@/lib/postStore';
import { getAccountKey, getAccountUsername, getCurrentUser, getProfileId, subscribeToAccount } from '@/lib/accountStore';
import { formatPostTime } from '@/lib/postTime';
import { getMemberId } from '@/lib/memberApi';

export type FeedPost = {
  id: string;
  author: string;
  initials: string;
  role: string;
  location: string;
  posted: string;
  description: string;
  tags: string[];
  body?: string;
  media?: { uri: string; type: 'image' | 'video' };
  likes?: number;
  comments?: number;
  shares?: number;
  ownerId?: string;
  isJob?: boolean;
  available?: boolean;
  createdAt?: string;
  trainingExample?: boolean;
};

export const POSTS: FeedPost[] = [
  {
    id: 'sample-unavailable',
    author: 'Nomsa D.',
    initials: 'ND',
    role: 'Market stall assistant',
    location: 'Soweto · Position filled',
    posted: 'Recently',
    createdAt: '2026-10-12T08:00:00.000Z',
    description: 'Help customers at a Soweto market stall, arrange stock and assist with payments. The shift is from 08:00 to 16:00. Reliability and friendly customer service are required. All workers have now been found, so this opportunity is unavailable and applications are closed.',
    tags: ['Example', 'Position filled'],
    isJob: true,
    available: false,
    trainingExample: true,
  },
  {
    id: '1',
    author: 'Thando M.',
    initials: 'TM',
    role: 'Weekend events assistant',
    location: 'Soweto · This weekend',
    posted: 'Recently',
    createdAt: '2026-11-02T09:00:00.000Z',
    description: 'Looking for a reliable person to help with guest check-in and setup at a local community event.',
    tags: ['Weekend', 'Hospitality'],
    isJob: true,
    available: true,
    trainingExample: true,
  },
  {
    id: '2',
    author: 'Lerato K.',
    initials: 'LK',
    role: 'Home garden helper',
    location: 'Randburg · Flexible',
    posted: 'Recently',
    createdAt: '2026-11-02T08:30:00.000Z',
    description: 'Need help preparing a small garden twice a month. Experience with planting is helpful but not required.',
    tags: ['Part-time', 'Outdoor'],
    isJob: true,
    available: true,
    trainingExample: true,
  },
  {
    id: '3',
    author: 'Mpho N.',
    initials: 'MN',
    role: 'Errand runner',
    location: 'Johannesburg · Today',
    posted: 'Recently',
    createdAt: '2026-11-01T08:00:00.000Z',
    description: 'I am looking for someone nearby who can help with a few local errands this afternoon.',
    tags: ['Flexible', 'Local'],
    isJob: true,
    available: true,
    trainingExample: true,
  },
];

export function FeedCard({ post }: { post: FeedPost }) {
  "use no memo";
  const colors = useColors();
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const ownPost = !!getCurrentUser() && post.ownerId === getAccountKey();
  const [commentOpen, setCommentOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const lastTap = useRef<number | null>(null);
  const heart = useRef(new Animated.Value(0)).current;
  const [heartVisible, setHeartVisible] = useState(false);
  useSyncExternalStore(subscribeToPosts, getPostVersion, getPostVersion);
  const account = useSyncExternalStore(subscribeToAccount, getCurrentUser, getCurrentUser);
  const ownJob = post.isJob !== false && !!account && post.ownerId === getAccountKey(account);
  const available = isPostAvailable(post.id, post.available);
  const interaction = getPostInteraction(post.id, {
    likes: post.likes ?? 0,
    comments: post.comments ?? 0,
    shares: post.shares ?? 0,
  });

  const doAction = (action: 'save' | 'mute' | 'report' | 'restrict' | 'block') => {
    if (action === 'report') {
      setReportOpen(true);
      setMenuOpen(false);
      setActionMessage('');
      return;
    }
    applyPostAction(post.id, action);
    setActionMessage(
      action === 'save'
        ? interaction.saved
          ? 'Post removed from Saved Posts.'
          : 'Post saved.'
        : `${action[0].toUpperCase()}${action.slice(1)} applied.`,
    );
    setMenuOpen(false);
  };

  const submitComment = () => {
    if (!comment.trim()) {
      return;
    }
    if (!addPostComment(post.id, comment)) {
      setActionMessage('Log in to add a comment.');
      return;
    }
    setComment('');
  };
  const handlePostTap = () => {
    const now = Date.now();
    if (lastTap.current !== null && now - lastTap.current <= 300) {
      likePost(post.id);
      setHeartVisible(true);
      heart.stopAnimation();
      heart.setValue(0);
      Animated.sequence([
        Animated.spring(heart, { toValue: 1, friction: 5, useNativeDriver: true }),
        Animated.delay(450),
        Animated.timing(heart, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start(({ finished }) => { if (finished) setHeartVisible(false); });
      lastTap.current = null;
    } else {
      lastTap.current = now;
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.cardHeader}>
        <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
          <Text style={[styles.avatarText, { color: colors.accentForeground }]}>
            {post.initials}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${post.author}'s profile`}
          onPress={() => router.push({ pathname: '/member-profile', params: { member: getProfileId(post.ownerId, post.author) } })}
          style={styles.authorBlock}
        >
          <Text style={[styles.author, { color: colors.foreground }]}>{post.author}</Text>
          <Text style={[styles.posted, { color: colors.mutedForeground }]}>{formatPostTime(post)}</Text>
        </Pressable>
        {post.isJob !== false ? (
          ownJob ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={available ? 'Mark job unavailable' : 'Mark job available'}
              onPress={async () => {
                if (!await setJobAvailability(post.id, !available)) {
                  setActionMessage('Could not update this post. Check your connection and try again.');
                }
              }}
              style={{ alignItems: 'center', marginRight: 12 }}
            >
              <View style={[styles.statusDot, { backgroundColor: available ? colors.primary : colors.destructive }]} />
              <Text style={{ fontSize: 10, color: available ? colors.primary : colors.destructive }}>{available ? 'Available' : 'Unavailable'}</Text>
            </Pressable>
          ) : (
            <View accessibilityLabel={available ? 'Job available' : 'Job unavailable'} style={{ marginRight: 12 }}>
              <View style={[styles.statusDot, { backgroundColor: available ? colors.primary : colors.destructive }]} />
              <Text style={{ fontSize: 10, color: available ? colors.primary : colors.destructive }}>{available ? 'Available' : 'Unavailable'}</Text>
            </View>
          )
        ) : null}
        <Pressable
          accessibilityLabel="More post options"
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => { setMenuOpen((open) => !open); setDeleteConfirm(false); }}
        >
          <Feather name="more-horizontal" size={20} color={colors.mutedForeground} />
        </Pressable>
      </View>
      {menuOpen ? (
        <View style={[styles.postMenu, { backgroundColor: colors.secondary }]}>
          {ownPost && (deleteConfirm ? <View style={{ gap: 12, padding: 12 }}>
            <Text style={{ color: colors.foreground }}>Delete this post?</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Confirm delete post" onPress={async () => {
              if (!await deleteUserPost(post.id)) setActionMessage('This post cannot be deleted. Check your connection and try again.');
              setMenuOpen(false); setDeleteConfirm(false);
            }}><Text style={{ color: colors.destructive }}>Delete post</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Cancel post deletion" onPress={() => setDeleteConfirm(false)}><Text style={{ color: colors.primary }}>Cancel</Text></Pressable>
          </View> : <View>
            <Pressable accessibilityRole="button" accessibilityLabel="Edit post" onPress={() => { setMenuOpen(false); router.push({ pathname: '/create', params: { edit: post.id } }); }} style={styles.menuItem}>
              <Feather name="edit-2" size={15} color={colors.primary} /><Text style={[styles.menuLabel, { color: colors.secondaryForeground }]}>Edit post</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Delete post" onPress={() => setDeleteConfirm(true)} style={styles.menuItem}>
              <Feather name="trash-2" size={15} color={colors.destructive} /><Text style={[styles.menuLabel, { color: colors.destructive }]}>Delete post</Text>
            </Pressable>
          </View>)}
          {(['save', 'mute', 'report', 'restrict', 'block'] as const).map((action) => (
            <Pressable
              accessibilityRole="button"
              key={action}
              onPress={() => doAction(action)}
              style={({ pressed }) => [
                styles.menuItem,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Feather
                name={
                  action === 'save'
                    ? 'bookmark'
                    : action === 'mute'
                      ? 'volume-x'
                      : action === 'report'
                        ? 'flag'
                        : action === 'restrict'
                          ? 'slash'
                          : 'user-x'
                }
                size={15}
                color={colors.primary}
              />
              <Text style={[styles.menuLabel, { color: colors.secondaryForeground }]}>
                {action === 'save' && interaction.saved ? 'Unsave' : action[0].toUpperCase() + action.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {reportOpen ? (
        <View style={[styles.reportPanel, { backgroundColor: colors.secondary }]}>
          <Text style={{ color: colors.foreground, fontFamily: 'Inter_600SemiBold' }}>Why are you reporting this post?</Text>
          <TextInput
            accessibilityLabel="Report reason"
            placeholder="Describe the reason..."
            placeholderTextColor={colors.mutedForeground}
            multiline
            maxLength={500}
            value={reportReason}
            onChangeText={setReportReason}
            style={[styles.commentInput, { color: colors.foreground }]}
          />
          <View style={{ flexDirection: 'row', gap: 20 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Cancel report" onPress={() => { setReportOpen(false); setReportReason(''); }}>
              <Text style={{ color: colors.mutedForeground }}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Submit report"
              disabled={reportReason.trim().length < 3}
              onPress={async () => {
                try {
                  if (await submitPostReport(post.id, reportReason)) {
                    setReportOpen(false);
                    setReportReason('');
                    setActionMessage('Your report was sent to the admin team.');
                  }
                } catch (error) {
                  setActionMessage(error instanceof Error ? error.message : 'Could not send the report. Try again.');
                }
              }}
              style={{ opacity: reportReason.trim().length >= 3 ? 1 : 0.4 }}
            >
              <Text style={{ color: colors.primary }}>Submit report</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {actionMessage ? (
        <Text style={[styles.actionMessage, { color: colors.primary }]}>
          {actionMessage}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Post: ${post.role}`}
        accessibilityHint="Double tap to like this post."
        onPress={handlePostTap}
        onAccessibilityTap={() => likePost(post.id)}
        testID={`post-content-${post.id}`}
      >
      <Text style={[styles.role, { color: colors.foreground }]}>{post.role}</Text>
      <Text style={[styles.location, { color: colors.primary }]}>{post.location}</Text>
      <Text style={[styles.description, { color: colors.mutedForeground }]}>
        {post.body ?? post.description}
      </Text>

      {post.media ? (
        post.media.type === 'image' ? (
          <Image source={{ uri: post.media.uri }} style={styles.mediaPreview} />
        ) : (
          <View style={[styles.videoPreview, { backgroundColor: colors.secondary }]}>
            <Feather name="play-circle" size={32} color={colors.primary} />
            <Text style={[styles.videoLabel, { color: colors.secondaryForeground }]}>
              Video post
            </Text>
          </View>
        )
      ) : null}

      {post.tags.length > 0 ? (
        <View style={styles.tags}>
          {post.tags.map((tag) => (
            <View key={tag} style={[styles.tag, { backgroundColor: colors.secondary }]}>
              <Text style={[styles.tagText, { color: colors.secondaryForeground }]}>{tag}</Text>
            </View>
          ))}
        </View>
      ) : null}

      </Pressable>
      {heartVisible && <Animated.View pointerEvents="none" accessibilityLabel="Liked" testID={`like-heart-${post.id}`} style={{ position: 'absolute', top: 110, alignSelf: 'center', zIndex: 5, opacity: heart, transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.2] }) }] }}>
        <Ionicons name="heart" size={86} color={colors.destructive} />
      </Animated.View>}
      <View style={styles.interactionArea}>
          <View style={styles.interactionRow}>
            <Pressable
              accessibilityLabel={interaction.liked ? 'Unlike post' : 'Like post'}
              accessibilityRole="button"
              onPress={() => togglePostLike(post.id)}
              style={styles.interactionButton}
            >
              <Ionicons
                name={interaction.liked ? 'heart' : 'heart-outline'}
                size={17}
                color={interaction.liked ? colors.destructive : colors.mutedForeground}
              />
              <Text style={[styles.stat, { color: colors.mutedForeground }]}>
                {interaction.likes}
              </Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Comment on post"
              accessibilityRole="button"
              onPress={() => setCommentOpen((open) => !open)}
              style={styles.interactionButton}
            >
              <Feather name="message-circle" size={17} color={colors.mutedForeground} />
              <Text style={[styles.stat, { color: colors.mutedForeground }]}>
                {interaction.comments}
              </Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Share post"
              accessibilityRole="button"
              onPress={() => sharePost(post.id)}
              style={styles.interactionButton}
            >
              <Feather name="share-2" size={17} color={colors.mutedForeground} />
              <Text style={[styles.stat, { color: colors.mutedForeground }]}>
                {interaction.shares}
              </Text>
            </Pressable>
          </View>
          {commentOpen ? (
            <View>
              {getPostComments(post.id).length === 0 ? (
                <Text style={{ color: colors.mutedForeground, marginTop: 12 }}>No comments yet.</Text>
              ) : getPostComments(post.id).map((entry) => (
                <View key={entry.id} style={[styles.reportPanel, { backgroundColor: colors.secondary }]}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`View ${entry.author}'s profile`} onPress={() => router.push({ pathname: '/member-profile', params: { member: getProfileId(entry.ownerId, entry.author) } })}>
                    <Text style={{ color: colors.primary, fontFamily: 'Inter_600SemiBold' }}>@{getAccountUsername(entry.ownerId, entry.author)}</Text>
                  </Pressable>
                  <Text style={{ color: colors.foreground }}>{entry.text}</Text>
                </View>
              ))}
              <View style={[styles.commentComposer, { borderColor: colors.border }]}>
              <TextInput
                onChangeText={setComment}
                placeholder="Write a comment..."
                placeholderTextColor={colors.mutedForeground}
                style={[styles.commentInput, { color: colors.foreground }]}
                value={comment}
              />
              <Pressable
                accessibilityLabel="Send comment"
                accessibilityRole="button"
                disabled={!comment.trim()}
                onPress={submitComment}
                style={{ opacity: comment.trim() ? 1 : 0.4 }}
              >
                <Feather name="send" size={17} color={colors.primary} />
              </Pressable>
              </View>
            </View>
          ) : null}
      </View>
    </View>
  );
}

export function getFeedPosts(): FeedPost[] {
  const memberId = getMemberId();
  const sharedPosts = getCommunityPosts()
    .map((post) => {
      const ownPost = post.ownerId === memberId;
      const createdAt = new Date(post.createdAt);
      return {
        id: ownPost ? post.clientId : post.id,
        author: post.author,
        initials: post.author.slice(0, 2).toUpperCase(),
        role: post.isJob ? 'Job opportunity' : 'Community post',
        location: 'Shared with the community',
        posted: Number.isNaN(createdAt.getTime()) ? 'Recently shared' : createdAt.toLocaleString(),
        description: post.body, body: post.body, tags: [],
        likes: post.likes, comments: post.comments, shares: post.shares,
        ownerId: ownPost ? getAccountKey() : post.ownerId,
        isJob: post.isJob, available: post.available, createdAt: post.createdAt,
      };
    });
  return [...sharedPosts, ...POSTS];
}

export default function HomeScreen() {
  "use no memo";
  const colors = useColors();
  const userPosts = useSyncExternalStore(
    subscribeToPosts,
    getUserPosts,
    getUserPosts,
  );
  useSyncExternalStore(subscribeToPosts, getPostVersion, getPostVersion);
  const account = useSyncExternalStore(
    subscribeToAccount,
    getCurrentUser,
    getCurrentUser,
  );
  const [showUploadSuccess, setShowUploadSuccess] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshError('');
    try { await refreshPostStore(); }
    catch (error) { setRefreshError(error instanceof Error ? error.message : 'Could not refresh your feed. Please try again.'); }
    finally { setRefreshing(false); }
  };

  useFocusEffect(useCallback(() => {
    let active = true;
    let syncing = false;
    const syncFeed = async () => {
      if (!active || syncing || !getMemberId()) return;
      syncing = true;
      try {
        await refreshPostStore();
        if (active) setRefreshError('');
      } catch (error) {
        if (active) setRefreshError(error instanceof Error ? error.message : 'Could not refresh your feed. Please try again.');
      } finally {
        syncing = false;
      }
    };
    void syncFeed();
    const interval = setInterval(() => { void syncFeed(); }, 15_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [account?.publicId]));

  useEffect(() => {
    if (consumeUploadSuccess()) {
      setShowUploadSuccess(true);
      const timeout = setTimeout(() => setShowUploadSuccess(false), 3500);
      return () => clearTimeout(timeout);
    }
  }, [userPosts]);
  const feedPosts = getFeedPosts();
  feedPosts.forEach((post) =>
    registerPostSummary({
      id: post.id,
      author: post.author,
      body: post.body ?? post.description,
      posted: post.posted,
      ownerId: post.ownerId,
    }),
  );
  const hiddenPostIds = new Set(
    feedPosts
      .filter((post) => {
        const interaction = getPostInteraction(post.id);
        return interaction.muted || interaction.blocked || interaction.restricted;
      })
      .map((post) => post.id),
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <MainHeader
        title={`Welcome ${account?.username ?? 'User'}`}
        rightAction={
          <View style={{ flexDirection: 'row', gap: 18 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Refresh feed" disabled={refreshing} onPress={() => void refresh()}>
            <Feather name="refresh-cw" size={21} color={colors.primary} />
          </Pressable>
          <Pressable
            accessibilityLabel="Open inbox"
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => router.push('/inbox')}
            style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}
            testID="inbox-button"
          >
            <Feather name="inbox" size={21} color={colors.primary} />
          </Pressable>
          </View>
        }
      />
      {refreshing || refreshError ? <Text style={{ color: refreshError ? colors.destructive : colors.primary, paddingHorizontal: 20 }}>{refreshError || 'Refreshing feed...'}</Text> : null}
      {showUploadSuccess ? (
        <View style={[styles.successBanner, { backgroundColor: colors.primary }]}>
          <Feather name="check-circle" size={17} color={colors.primaryForeground} />
          <Text style={[styles.successText, { color: colors.primaryForeground }]}>
            POST UPLOAD SUCCESSFULLY
          </Text>
        </View>
      ) : null}
      <FlatList
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        contentContainerStyle={styles.listContent}
        data={feedPosts.filter((post) => !hiddenPostIds.has(post.id))}
        keyExtractor={(post) => post.id}
        renderItem={({ item }) => <FeedCard post={item} />}
        scrollEnabled
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  statusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  reportPanel: {
    padding: 12,
    borderRadius: 12,
    gap: 8,
    marginTop: 12,
  },
  screen: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 14,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 17,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
  },
  authorBlock: {
    flex: 1,
    marginLeft: 10,
  },
  author: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  posted: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: 3,
  },
  role: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    letterSpacing: -0.3,
  },
  location: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    marginTop: 6,
  },
  description: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 12,
  },
  tags: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  tag: {
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  tagText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
  },
  mediaPreview: {
    width: '100%',
    height: 190,
    borderRadius: 14,
    marginTop: 15,
  },
  videoPreview: {
    height: 150,
    borderRadius: 14,
    marginTop: 15,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  videoLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  stats: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 16,
  },
  interactionArea: {
    marginTop: 16,
  },
  interactionRow: {
    flexDirection: 'row',
    gap: 22,
  },
  interactionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  commentComposer: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 12,
    marginTop: 12,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
  },
  commentInput: {
    flex: 1,
    minHeight: 38,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
  postMenu: {
    borderRadius: 13,
    paddingVertical: 5,
    marginBottom: 13,
  },
  menuItem: {
    minHeight: 34,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  menuLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
  },
  actionMessage: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 2,
  },
  stat: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
  },
  successBanner: {
    marginHorizontal: 20,
    marginBottom: 14,
    borderRadius: 13,
    minHeight: 46,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  successText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 0.2,
  },
});